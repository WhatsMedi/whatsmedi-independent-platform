import type { AccountAuthorization } from '../operations/account-authorization'
import { OperationalError } from '../operations/service'
import { deriveHealthMap, type HealthMapEntry } from '../health-os/health-map'

export type Gate5ProviderState =
  | 'reserved'
  | 'accepted'
  | 'rejected'
  | 'cancelled'
  | 'failed'
  | 'completed'

export type Gate5SeekerRequest = Readonly<{
  id: string
  accountId: string
  personId: string
  appointmentId: string
  correlationId: string
  state: Gate5ProviderState
  version: number
}>

export type ActiveConsent = Readonly<{
  id: string
  status: string
  grantedAt: string | null
  expiresAt: string | null
}>

export type ProviderDecisionEvent = Readonly<{
  id: string
  state: Gate5ProviderState
  version: number
  action: string | null
  clarificationId: string | null
  title: string
  source: string
  sourceReference: string
  occurredAt: string
  recordedAt: string
}>

export type Gate5Clarification = Readonly<{
  id: string
  state: 'awaiting_seeker_reply' | 'seeker_replied'
  question: string
  reply: string | null
  version: number
}>

export type SeekerConversation = Readonly<{
  id: string
  accountId: string
  userId: string | null
}>

export type Gate5FollowUp = Readonly<{
  id: string
  status: string
  followUpType: string
  scheduledAt: string
  metadata: Record<string, unknown>
}>

export interface Gate5SeekerReturnRepository {
  findRequest(requestId: string): Promise<Gate5SeekerRequest | null>
  findSeekerConversation(input: {
    request: Gate5SeekerRequest
    userId: string | null
  }): Promise<SeekerConversation | null>
  findConsent(input: {
    request: Gate5SeekerRequest
    purpose: 'appointment_booking' | 'follow_up'
  }): Promise<ActiveConsent | null>
  findProviderDecisionEvent(
    request: Gate5SeekerRequest
  ): Promise<ProviderDecisionEvent | null>
  findClarification(input: {
    request: Gate5SeekerRequest
    clarificationId: string
  }): Promise<Gate5Clarification | null>
  findFollowUp(request: Gate5SeekerRequest): Promise<Gate5FollowUp | null>
  syncFollowUp(input: {
    request: Gate5SeekerRequest
    followUp: Gate5FollowUp
    providerEvent: ProviderDecisionEvent
  }): Promise<Gate5FollowUp>
  appendConversationMessage(input: {
    conversation: SeekerConversation
    messageId: string
    content: string
  }): Promise<{ created: boolean }>
}

export type SeekerProviderStatus = Readonly<{
  requestId: string
  correlationId: string
  state: Gate5ProviderState
  version: number
  message: string
  conversationRecorded: boolean
  followUp: Readonly<{ id: string; status: string; scheduledAt: string }> | null
  clarification: Readonly<{
    id: string
    state: Gate5Clarification['state']
    question: string
    replyRecorded: boolean
  }> | null
  healthMap: readonly HealthMapEntry[]
}>

const decisionStates = new Set<Gate5ProviderState>([
  'accepted',
  'rejected',
  'cancelled',
  'failed',
  'completed',
])

function active(consent: ActiveConsent | null) {
  const grantedAt = consent?.grantedAt ? Date.parse(consent.grantedAt) : Number.NaN
  return Boolean(
    consent &&
      consent.status === 'active' &&
      Number.isFinite(grantedAt) &&
      grantedAt <= Date.now() &&
      (consent.expiresAt == null || Date.parse(consent.expiresAt) > Date.now())
  )
}

function seekerMessage(
  state: Gate5ProviderState,
  providerEvent: ProviderDecisionEvent | null,
  clarification: Gate5Clarification | null
) {
  if (providerEvent?.action === 'REQUEST_CLARIFICATION' && clarification) {
    return clarification.state === 'seeker_replied'
      ? 'Your response to the provider’s clarification was recorded. The provider can review it in the same request.'
      : `The provider requested clarification: ${clarification.question}`
  }
  switch (state) {
    case 'accepted':
      return 'Provider accepted your request. Your next step remains subject to the provider’s confirmed workflow.'
    case 'rejected':
      return 'Provider could not accept your request. You can review other verified options.'
    case 'cancelled':
      return 'This request was cancelled. No further provider action will occur from this request.'
    case 'completed':
      return 'The provider recorded this request as completed. Review any provider-provided information with the provider.'
    case 'failed':
      return 'This request could not be completed. A responsible team member should review the request.'
    default:
      return 'Your request is awaiting a provider response.'
  }
}

function returnMessageId(request: Gate5SeekerRequest) {
  return `wm-internal:g5-return:${request.id}:${request.version}`
}

/**
 * Converts an already-authoritative Gate 5 provider decision into a durable,
 * seeker-owned conversation entry. It never sends a transport message or
 * grants execution authority; transport delivery remains separately gated.
 */
export class Gate5SeekerReturnService {
  constructor(private readonly repository: Gate5SeekerReturnRepository) {}

  async publishProviderDecision(input: {
    requestId: string
    state: Gate5ProviderState
    version: number
  }): Promise<SeekerProviderStatus> {
    const request = await this.requiredRequest(input.requestId)
    if (request.state !== input.state || request.version !== input.version)
      throw new OperationalError('Provider decision is not authoritative', '23505')
    return this.describe(request, null, true)
  }

  async readForSeeker(
    actor: AccountAuthorization,
    requestId: string
  ): Promise<SeekerProviderStatus> {
    const request = await this.requiredRequest(requestId)
    if (request.accountId !== actor.accountId)
      throw new OperationalError('Seeker request unavailable', '42501')
    return this.describe(request, actor.userId, false)
  }

  private async requiredRequest(requestId: string) {
    const request = await this.repository.findRequest(requestId)
    if (!request) throw new OperationalError('Seeker request unavailable', '42501')
    return request
  }

  private async describe(
    request: Gate5SeekerRequest,
    userId: string | null,
    recordConversation: boolean
  ): Promise<SeekerProviderStatus> {
    const conversation = await this.repository.findSeekerConversation({
      request,
      userId,
    })
    if (!conversation)
      throw new OperationalError('Seeker request unavailable', '42501')

    const appointmentConsent = await this.repository.findConsent({
      request,
      purpose: 'appointment_booking',
    })
    if (!appointmentConsent || !active(appointmentConsent))
      throw new OperationalError('Active seeker consent required', '42501')

    const providerEvent = await this.repository.findProviderDecisionEvent(request)
    if (decisionStates.has(request.state)) {
      if (
        !providerEvent ||
        providerEvent.state !== request.state ||
        providerEvent.version !== request.version
      )
        throw new OperationalError('Authoritative provider decision unavailable', '23505')
    }

    const clarification = providerEvent?.clarificationId
      ? await this.repository.findClarification({
          request,
          clarificationId: providerEvent.clarificationId,
        })
      : null
    if (providerEvent?.action === 'REQUEST_CLARIFICATION' && !clarification)
      throw new OperationalError('Authoritative provider clarification unavailable', '23505')

    let followUp = await this.repository.findFollowUp(request)
    if (
      recordConversation &&
      decisionStates.has(request.state)
    ) {
      const followUpConsent = await this.repository.findConsent({
        request,
        purpose: 'follow_up',
      })
      // A decision remains durable even when follow-up consent is absent.
      // Do not create or modify a protected follow-up without that consent.
      if (active(followUpConsent)) {
        if (!followUp || !providerEvent)
          throw new OperationalError('Governed follow-up unavailable', 'P0001')
        followUp = await this.repository.syncFollowUp({
          request,
          followUp,
          providerEvent,
        })
      }
    }

    const message = seekerMessage(request.state, providerEvent, clarification)
    let conversationRecorded = false
    if (recordConversation) {
      const recorded = await this.repository.appendConversationMessage({
        conversation,
        messageId: returnMessageId(request),
        content: message,
      })
      conversationRecorded = recorded.created
    }

    const healthMap = providerEvent
      ? deriveHealthMap([
          {
            id: providerEvent.id,
            subjectId: request.personId,
            eventType: providerEvent.state,
            summary: providerEvent.title,
            occurredAt: providerEvent.occurredAt,
            recordedAt: providerEvent.recordedAt,
            dedupeKey: `gate5-provider-decision:${request.id}:${request.version}`,
            provenance: `${providerEvent.source}:${providerEvent.sourceReference}`,
            consentReference: `whatsmedi_person_authorization:${appointmentConsent.id}`,
            consentActive: true,
          },
        ])
      : []

    return {
      requestId: request.id,
      correlationId: request.correlationId,
      state: request.state,
      version: request.version,
      message,
      conversationRecorded,
      followUp: followUp
        ? {
            id: followUp.id,
            status: followUp.status,
            scheduledAt: followUp.scheduledAt,
          }
        : null,
      clarification: clarification
        ? {
            id: clarification.id,
            state: clarification.state,
            question: clarification.question,
            replyRecorded: clarification.reply !== null,
          }
        : null,
      healthMap,
    }
  }
}

export { returnMessageId }
