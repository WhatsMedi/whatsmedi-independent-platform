import { describe, expect, it } from 'vitest'
import type { AccountAuthorization } from '../operations/account-authorization'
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

const accountId = '10000000-0000-4000-8000-000000000001'
const otherAccountId = '10000000-0000-4000-8000-000000000002'
const seekerId = '20000000-0000-4000-8000-000000000001'
const otherUserId = '20000000-0000-4000-8000-000000000002'
const requestId = '30000000-0000-4000-8000-000000000001'
const now = () => new Date(Date.now() - 60_000).toISOString()

class Fixture implements Gate5SeekerReturnRepository {
  request: Gate5SeekerRequest = {
    id: requestId,
    accountId,
    personId: seekerId,
    appointmentId: requestId,
    correlationId: 'wamid.synthetic.gate5-return',
    state: 'accepted',
    version: 2,
  }
  appointmentConsent: ActiveConsent = {
    id: '40000000-0000-4000-8000-000000000001',
    status: 'active',
    grantedAt: now(),
    expiresAt: null,
  }
  followUpConsent: ActiveConsent = {
    id: '40000000-0000-4000-8000-000000000002',
    status: 'active',
    grantedAt: now(),
    expiresAt: null,
  }
  event: ProviderDecisionEvent = {
    id: '50000000-0000-4000-8000-000000000001',
    state: 'accepted',
    version: 2,
    action: 'ACCEPT',
    clarificationId: null,
    title: 'Provider request accepted',
    source: 'provider_entered',
    sourceReference: requestId,
    occurredAt: now(),
    recordedAt: now(),
  }
  clarification: Gate5Clarification | null = null
  followUp: Gate5FollowUp = {
    id: '60000000-0000-4000-8000-000000000001',
    status: 'scheduled',
    followUpType: 'provider_confirmation',
    scheduledAt: now(),
    metadata: {},
  }
  conversation: SeekerConversation = {
    id: '70000000-0000-4000-8000-000000000001',
    accountId,
    userId: seekerId,
  }
  messages: Array<{ messageId: string; content: string }> = []
  syncCount = 0

  async findRequest(id: string) {
    return id === this.request.id ? this.request : null
  }

  async findSeekerConversation(input: { request: Gate5SeekerRequest; userId: string | null }) {
    if (input.request.id !== this.request.id) return null
    if (input.userId && input.userId !== this.conversation.userId) return null
    return this.conversation
  }

  async findConsent(input: { purpose: 'appointment_booking' | 'follow_up' }) {
    return input.purpose === 'appointment_booking'
      ? this.appointmentConsent
      : this.followUpConsent
  }

  async findProviderDecisionEvent() {
    return this.event
  }

  async findClarification(input: { clarificationId: string }) {
    return input.clarificationId === this.clarification?.id ? this.clarification : null
  }

  async findFollowUp() {
    return this.followUp
  }

  async syncFollowUp(input: {
    request: Gate5SeekerRequest
    followUp: Gate5FollowUp
    providerEvent: ProviderDecisionEvent
  }) {
    this.syncCount += 1
    this.followUp = {
      ...input.followUp,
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
        },
      },
    }
    return this.followUp
  }

  async appendConversationMessage(input: {
    conversation: SeekerConversation
    messageId: string
    content: string
  }) {
    if (input.conversation.id !== this.conversation.id) throw new Error('unexpected conversation')
    if (this.messages.some((message) => message.messageId === input.messageId))
      return { created: false }
    this.messages.push({ messageId: input.messageId, content: input.content })
    return { created: true }
  }
}

function actor(overrides: Partial<AccountAuthorization> = {}) {
  return {
    accountId,
    userId: seekerId,
    role: 'owner',
    ...overrides,
  } as AccountAuthorization
}

function setDecision(fixture: Fixture, state: Extract<Gate5ProviderState, 'accepted' | 'rejected'>) {
  fixture.request = { ...fixture.request, state }
  fixture.event = { ...fixture.event, state, action: state === 'accepted' ? 'ACCEPT' : 'REJECT', title: `Provider request ${state}` }
}

describe('Gate 5 seeker return', () => {
  it('records one durable conversation result, synchronizes the governed follow-up, and reads a current HealthMap contribution', async () => {
    const fixture = new Fixture()
    const service = new Gate5SeekerReturnService(fixture)

    const first = await service.publishProviderDecision({ requestId, state: 'accepted', version: 2 })
    const replay = await service.publishProviderDecision({ requestId, state: 'accepted', version: 2 })
    const status = await service.readForSeeker(actor(), requestId)

    expect(first).toMatchObject({ state: 'accepted', conversationRecorded: true, followUp: { status: 'scheduled' } })
    expect(replay.conversationRecorded).toBe(false)
    expect(fixture.messages).toHaveLength(1)
    expect(fixture.messages[0]?.content).toContain('Provider accepted your request')
    expect(fixture.followUp.metadata).toMatchObject({
      gate5ProviderDecision: { requestId, version: 2, state: 'accepted' },
    })
    expect(status).toMatchObject({ state: 'accepted', conversationRecorded: false })
    expect(status.healthMap).toHaveLength(1)
    expect(status.healthMap[0]).toMatchObject({
      eventId: fixture.event.id,
      consentReference: `whatsmedi_person_authorization:${fixture.appointmentConsent.id}`,
      freshness: 'CURRENT',
    })
  })

  it('fails closed for a stale provider event, future/revoked consent, and a same-tenant foreign seeker without recording a message', async () => {
    const fixture = new Fixture()
    const service = new Gate5SeekerReturnService(fixture)
    fixture.event = { ...fixture.event, version: 1 }
    await expect(service.publishProviderDecision({ requestId, state: 'accepted', version: 2 }))
      .rejects.toMatchObject({ code: '23505' })
    expect(fixture.messages).toHaveLength(0)

    fixture.event = { ...fixture.event, version: 2 }
    fixture.appointmentConsent = {
      ...fixture.appointmentConsent,
      grantedAt: new Date(Date.now() + 60_000).toISOString(),
    }
    await expect(service.publishProviderDecision({ requestId, state: 'accepted', version: 2 }))
      .rejects.toMatchObject({ code: '42501' })
    expect(fixture.messages).toHaveLength(0)

    fixture.appointmentConsent = { ...fixture.appointmentConsent, grantedAt: now(), status: 'revoked' }
    await expect(service.readForSeeker(actor(), requestId)).rejects.toMatchObject({ code: '42501' })
    fixture.appointmentConsent = { ...fixture.appointmentConsent, status: 'active' }
    await expect(service.readForSeeker(actor({ userId: otherUserId }), requestId))
      .rejects.toMatchObject({ code: '42501' })
    await expect(service.readForSeeker(actor({ accountId: otherAccountId }), requestId))
      .rejects.toMatchObject({ code: '42501' })
  })

  it('cancels only the decision-specific follow-up after a rejected provider decision and does not mutate it without follow-up consent', async () => {
    const fixture = new Fixture()
    const service = new Gate5SeekerReturnService(fixture)
    setDecision(fixture, 'rejected')

    await service.publishProviderDecision({ requestId, state: 'rejected', version: 2 })
    expect(fixture.followUp.status).toBe('cancelled')
    expect(fixture.syncCount).toBe(1)

    const noConsent = new Fixture()
    noConsent.followUpConsent = { ...noConsent.followUpConsent, status: 'revoked' }
    const noConsentService = new Gate5SeekerReturnService(noConsent)
    await noConsentService.publishProviderDecision({ requestId, state: 'accepted', version: 2 })
    expect(noConsent.syncCount).toBe(0)
    expect(noConsent.messages).toHaveLength(1)
  })

  it('returns one correlated clarification to its seeker and exposes the durable reply state without a transport side effect', async () => {
    const fixture = new Fixture()
    fixture.request = { ...fixture.request, state: 'reserved', version: 2 }
    fixture.event = {
      ...fixture.event,
      state: 'reserved',
      version: 2,
      action: 'REQUEST_CLARIFICATION',
      clarificationId: '80000000-0000-4000-8000-000000000001',
      title: 'Provider requested clarification',
    }
    fixture.clarification = {
      id: fixture.event.clarificationId!,
      state: 'awaiting_seeker_reply',
      question: 'Please confirm the synthetic slot.',
      reply: null,
      version: 2,
    }
    const service = new Gate5SeekerReturnService(fixture)

    const published = await service.publishProviderDecision({ requestId, state: 'reserved', version: 2 })
    expect(published).toMatchObject({
      state: 'reserved',
      clarification: { id: fixture.clarification.id, state: 'awaiting_seeker_reply', replyRecorded: false },
      conversationRecorded: true,
    })
    expect(fixture.messages[0]?.content).toContain('Please confirm the synthetic slot.')

    fixture.request = { ...fixture.request, version: 3 }
    fixture.clarification = { ...fixture.clarification, state: 'seeker_replied', reply: 'Confirmed.' }
    const readback = await service.readForSeeker(actor(), requestId)
    expect(readback).toMatchObject({
      clarification: { id: fixture.clarification.id, state: 'seeker_replied', replyRecorded: true },
      conversationRecorded: false,
    })
    await expect(service.readForSeeker(actor({ userId: otherUserId }), requestId)).rejects.toMatchObject({ code: '42501' })
  })

  it('records completed provider state as a governed completed follow-up, not independent fulfilment', async () => {
    const fixture = new Fixture()
    fixture.request = { ...fixture.request, state: 'completed', version: 2 }
    fixture.event = { ...fixture.event, state: 'completed', action: 'COMPLETE', title: 'Provider request completed' }
    const result = await new Gate5SeekerReturnService(fixture).publishProviderDecision({
      requestId,
      state: 'completed',
      version: 2,
    })

    expect(result).toMatchObject({ state: 'completed', followUp: { status: 'completed' } })
    expect(fixture.followUp.metadata).toMatchObject({
      gate5ProviderDecision: { state: 'completed' },
    })
    expect(result.message).toContain('recorded this request as completed')
    expect(result.healthMap).toEqual([
      expect.objectContaining({ eventId: fixture.event.id, eventType: 'completed', freshness: 'CURRENT' }),
    ])
  })
})
