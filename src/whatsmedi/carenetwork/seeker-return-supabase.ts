import type { SupabaseClient } from '@supabase/supabase-js'
import { OperationalError } from '../operations/service'
import {
  Gate5SeekerReturnService,
  type ActiveConsent,
  type Gate5Clarification,
  type Gate5FollowUp,
  type Gate5ProviderState,
  type Gate5SeekerRequest,
  type Gate5SeekerReturnRepository,
  type ProviderDecisionEvent,
  type SeekerConversation,
} from './seeker-return'

type Row = Record<string, unknown>

function storageError(error: { message?: string; code?: string } | null) {
  if (error)
    throw new OperationalError(error.message || 'Operational storage unavailable', error.code || 'P0001')
}

function record(value: unknown): Row | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Row)
    : null
}

function text(value: unknown) {
  return typeof value === 'string' ? value : ''
}

function providerState(value: unknown): Gate5ProviderState | null {
  return ['reserved', 'accepted', 'rejected', 'cancelled', 'failed', 'completed'].includes(String(value))
    ? (value as Gate5ProviderState)
    : null
}

function requestFrom(row: Row | null): Gate5SeekerRequest | null {
  const state = providerState(row?.state)
  const version = row?.version
  if (
    !row ||
    !state ||
    !Number.isInteger(version) ||
    !text(row.id) ||
    !text(row.account_id) ||
    !text(row.person_id) ||
    !text(row.appointment_id) ||
    !text(row.correlation_id)
  )
    return null
  return {
    id: text(row.id),
    accountId: text(row.account_id),
    personId: text(row.person_id),
    appointmentId: text(row.appointment_id),
    correlationId: text(row.correlation_id),
    state,
    version: version as number,
  }
}

function followUpFrom(row: Row | null): Gate5FollowUp | null {
  if (
    !row ||
    !text(row.id) ||
    !text(row.status) ||
    !text(row.follow_up_type) ||
    !text(row.scheduled_at)
  )
    return null
  return {
    id: text(row.id),
    status: text(row.status),
    followUpType: text(row.follow_up_type),
    scheduledAt: text(row.scheduled_at),
    metadata: record(row.metadata) ?? {},
  }
}

function clarificationFrom(row: Row | null): Gate5Clarification | null {
  const state = text(row?.state)
  const version = row?.request_version
  if (
    !row ||
    !text(row.id) ||
    !text(row.question) ||
    !Number.isInteger(version) ||
    (state !== 'awaiting_seeker_reply' && state !== 'seeker_replied')
  )
    return null
  return {
    id: text(row.id),
    state,
    question: text(row.question),
    reply: text(row.reply) || null,
    version: version as number,
  }
}

/** Server-only adapter over existing Gate 5, conversation, consent and follow-up tables. */
export class SupabaseGate5SeekerReturnRepository
  implements Gate5SeekerReturnRepository
{
  constructor(private readonly db: SupabaseClient) {}

  async findRequest(requestId: string) {
    const { data, error } = await this.db
      .from('whatsmedi_provider_requests')
      .select('id,account_id,person_id,appointment_id,correlation_id,state,version')
      .eq('id', requestId)
      .maybeSingle()
    storageError(error)
    return requestFrom(record(data))
  }

  async findSeekerConversation(input: {
    request: Gate5SeekerRequest
    userId: string | null
  }): Promise<SeekerConversation | null> {
    const { data: messages, error: messagesError } = await this.db
      .from('messages')
      .select('conversation_id')
      .eq('message_id', input.request.correlationId)
      .eq('sender_type', 'customer')
      .order('created_at', { ascending: false })
      .limit(8)
    storageError(messagesError)

    for (const message of (messages ?? []) as Row[]) {
      const conversationId = text(message.conversation_id)
      if (!conversationId) continue
      const { data: conversation, error: conversationError } = await this.db
        .from('conversations')
        .select('id,account_id,user_id,contact_id')
        .eq('id', conversationId)
        .eq('account_id', input.request.accountId)
        .maybeSingle()
      storageError(conversationError)
      const conversationRow = record(conversation)
      if (!conversationRow || (input.userId && text(conversationRow.user_id) !== input.userId))
        continue
      const contactId = text(conversationRow.contact_id)
      if (!contactId) continue
      const { data: mapping, error: mappingError } = await this.db
        .from('whatsmedi_contact_mappings')
        .select('person_id')
        .eq('account_id', input.request.accountId)
        .eq('external_contact_id', contactId)
        .eq('person_id', input.request.personId)
        .maybeSingle()
      storageError(mappingError)
      if (!record(mapping)) continue
      return {
        id: text(conversationRow.id),
        accountId: text(conversationRow.account_id),
        userId: text(conversationRow.user_id) || null,
      }
    }
    return null
  }

  async findConsent(input: {
    request: Gate5SeekerRequest
    purpose: 'appointment_booking' | 'follow_up'
  }): Promise<ActiveConsent | null> {
    const { data, error } = await this.db
      .from('whatsmedi_person_authorizations')
      .select('id,status,granted_at,expires_at')
      .eq('account_id', input.request.accountId)
      .eq('person_id', input.request.personId)
      .eq('actor_type', 'patient')
      .eq('actor_id', input.request.personId)
      .eq('relationship', 'self')
      .eq('purpose', input.purpose)
      .order('granted_at', { ascending: false })
      .limit(1)
      .maybeSingle()
    storageError(error)
    const row = record(data)
    return row && text(row.id)
      ? {
          id: text(row.id),
          status: text(row.status),
          grantedAt: text(row.granted_at) || null,
          expiresAt: text(row.expires_at) || null,
        }
      : null
  }

  async findProviderDecisionEvent(
    request: Gate5SeekerRequest
  ): Promise<ProviderDecisionEvent | null> {
    const { data, error } = await this.db
      .from('whatsmedi_health_events')
      .select('id,event_type,title,metadata,source,source_reference,occurred_at,recorded_at,created_at')
      .eq('account_id', request.accountId)
      .eq('person_id', request.personId)
      .eq('event_type', 'provider_operational_state')
      .eq('source_reference', request.id)
      .eq('source', 'provider_entered')
      .order('occurred_at', { ascending: false })
      .limit(1)
      .maybeSingle()
    storageError(error)
    const row = record(data)
    const metadata = record(row?.metadata)
    const state = providerState(metadata?.providerState)
    const version = metadata?.version
    if (
      !row ||
      !state ||
      !Number.isInteger(version) ||
      !text(row.id) ||
      text(metadata?.gate) !== '5' ||
      text(metadata?.requestId) !== request.id
    )
      return null
    return {
      id: text(row.id),
      state,
      version: version as number,
      action: text(metadata?.providerAction) || null,
      clarificationId:
        text(metadata?.clarificationId) ||
        text(record(metadata?.clarification)?.interactionId) ||
        null,
      title: text(row.title),
      source: text(row.source),
      sourceReference: text(row.source_reference),
      occurredAt: text(row.occurred_at),
      recordedAt: text(row.recorded_at) || text(row.created_at),
    }
  }

  async findClarification(input: {
    request: Gate5SeekerRequest
    clarificationId: string
  }) {
    const { data, error } = await this.db
      .from('whatsmedi_provider_request_interactions')
      .select('id,provider_id,state,question,reply,request_version')
      .eq('id', input.clarificationId)
      .eq('account_id', input.request.accountId)
      .eq('request_id', input.request.id)
      .eq('person_id', input.request.personId)
      .eq('interaction_type', 'clarification')
      .maybeSingle()
    storageError(error)
    const clarificationRow = record(data)
    const clarification = clarificationFrom(clarificationRow)
    if (!clarification || clarification.state !== 'seeker_replied') return clarification

    // A seeker reply is an immutable child interaction rather than a mutation of
    // the provider's question. Bind every lookup to the original interaction's
    // tenant, request, person, and provider so a reply can never cross scopes.
    const providerId = text(clarificationRow?.provider_id)
    if (!providerId) return clarification
    const { data: replyData, error: replyError } = await this.db
      .from('whatsmedi_provider_request_interactions')
      .select('reply')
      .eq('parent_interaction_id', clarification.id)
      .eq('account_id', input.request.accountId)
      .eq('request_id', input.request.id)
      .eq('person_id', input.request.personId)
      .eq('provider_id', providerId)
      .eq('interaction_type', 'clarification_reply')
      .eq('state', 'seeker_replied')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()
    storageError(replyError)
    const reply = text(record(replyData)?.reply)
    return reply ? { ...clarification, reply } : clarification
  }

  async findFollowUp(request: Gate5SeekerRequest) {
    const { data, error } = await this.db
      .from('whatsmedi_follow_ups')
      .select('id,status,follow_up_type,scheduled_at,metadata')
      .eq('account_id', request.accountId)
      .eq('person_id', request.personId)
      .eq('appointment_id', request.appointmentId)
      .eq('follow_up_type', 'provider_confirmation')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()
    storageError(error)
    return followUpFrom(record(data))
  }

  async syncFollowUp(input: {
    request: Gate5SeekerRequest
    followUp: Gate5FollowUp
    providerEvent: ProviderDecisionEvent
  }) {
    const { data, error } = await this.db
      .from('whatsmedi_follow_ups')
      .update({
        status:
          input.request.state === 'completed'
            ? 'completed'
            : input.request.state === 'rejected' ||
                input.request.state === 'cancelled' ||
                input.request.state === 'failed'
              ? 'cancelled'
              : 'scheduled',
        metadata: {
          ...input.followUp.metadata,
          gate5ProviderDecision: {
            requestId: input.request.id,
            version: input.request.version,
            state: input.request.state,
            eventId: input.providerEvent.id,
            correlationId: input.request.correlationId,
            recordedAt: input.providerEvent.recordedAt,
          },
        },
        updated_at: new Date().toISOString(),
      })
      .eq('id', input.followUp.id)
      .eq('account_id', input.request.accountId)
      .eq('follow_up_type', 'provider_confirmation')
      .select('id,status,follow_up_type,scheduled_at,metadata')
      .single()
    storageError(error)
    const updated = followUpFrom(record(data))
    if (!updated) throw new OperationalError('Governed follow-up unavailable', 'P0001')
    return updated
  }

  async appendConversationMessage(input: {
    conversation: SeekerConversation
    messageId: string
    content: string
  }) {
    const { data, error } = await this.db
      .from('messages')
      .upsert(
        {
          conversation_id: input.conversation.id,
          sender_type: 'bot',
          content_type: 'text',
          content_text: input.content,
          message_id: input.messageId,
          status: 'sent',
        },
        { onConflict: 'conversation_id,message_id', ignoreDuplicates: true }
      )
      .select('id')
    storageError(error)
    const created = Array.isArray(data) && data.length > 0
    // The preview is a cache. Refresh it even on a duplicate replay so a
    // prior insert-then-preview failure heals without a second message.
    const { error: updateError } = await this.db
      .from('conversations')
      .update({
        last_message_text: input.content,
        last_message_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', input.conversation.id)
      .eq('account_id', input.conversation.accountId)
    storageError(updateError)
    return { created }
  }
}

export function publishGate5ProviderActionToSeeker(
  db: SupabaseClient,
  input: { requestId: string; state: Gate5ProviderState; version: number }
) {
  return new Gate5SeekerReturnService(
    new SupabaseGate5SeekerReturnRepository(db)
  ).publishProviderDecision(input)
}

/** Backward-compatible name for existing Accept/Reject callers. */
export const publishGate5ProviderDecisionToSeeker = publishGate5ProviderActionToSeeker

export function readGate5SeekerStatus(
  db: SupabaseClient,
  actor: import('../operations/account-authorization').AccountAuthorization,
  requestId: string
) {
  return new Gate5SeekerReturnService(
    new SupabaseGate5SeekerReturnRepository(db)
  ).readForSeeker(actor, requestId)
}
