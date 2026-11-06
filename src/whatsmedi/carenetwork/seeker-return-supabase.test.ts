import { describe, expect, it, vi } from 'vitest'
import { SupabaseGate5SeekerReturnRepository } from './seeker-return-supabase'

const conversation = {
  id: '10000000-0000-4000-8000-000000000001',
  accountId: '20000000-0000-4000-8000-000000000001',
  userId: '30000000-0000-4000-8000-000000000001',
}

describe('Supabase Gate 5 seeker return repository', () => {
  it('returns a seeker reply only when its immutable child interaction matches the same request scope', async () => {
    const clarificationQuery = {
      select: vi.fn(),
      eq: vi.fn(),
      maybeSingle: vi.fn(async () => ({
        data: {
          id: '40000000-0000-4000-8000-000000000001',
          provider_id: '50000000-0000-4000-8000-000000000001',
          state: 'seeker_replied',
          question: 'Please confirm the appointment time.',
          reply: null,
          request_version: 2,
        },
        error: null,
      })),
    }
    clarificationQuery.select.mockReturnValue(clarificationQuery)
    clarificationQuery.eq.mockReturnValue(clarificationQuery)

    const replyQuery = {
      select: vi.fn(),
      eq: vi.fn(),
      order: vi.fn(),
      limit: vi.fn(),
      maybeSingle: vi.fn(async () => ({
        data: { reply: 'Tomorrow at 10:00 works.' },
        error: null,
      })),
    }
    replyQuery.select.mockReturnValue(replyQuery)
    replyQuery.eq.mockReturnValue(replyQuery)
    replyQuery.order.mockReturnValue(replyQuery)
    replyQuery.limit.mockReturnValue(replyQuery)

    let interactionRead = 0
    const db = {
      from: vi.fn((table: string) => {
        expect(table).toBe('whatsmedi_provider_request_interactions')
        interactionRead += 1
        return interactionRead === 1 ? clarificationQuery : replyQuery
      }),
    }
    const repository = new SupabaseGate5SeekerReturnRepository(db as never)

    await expect(
      repository.findClarification({
        request: {
          id: '60000000-0000-4000-8000-000000000001',
          accountId: '20000000-0000-4000-8000-000000000001',
          personId: '70000000-0000-4000-8000-000000000001',
          appointmentId: '80000000-0000-4000-8000-000000000001',
          correlationId: 'wamid.original',
          state: 'reserved',
          version: 2,
        },
        clarificationId: '40000000-0000-4000-8000-000000000001',
      })
    ).resolves.toEqual({
      id: '40000000-0000-4000-8000-000000000001',
      state: 'seeker_replied',
      question: 'Please confirm the appointment time.',
      reply: 'Tomorrow at 10:00 works.',
      version: 2,
    })

    expect(replyQuery.eq).toHaveBeenCalledWith(
      'parent_interaction_id',
      '40000000-0000-4000-8000-000000000001'
    )
    expect(replyQuery.eq).toHaveBeenCalledWith('account_id', '20000000-0000-4000-8000-000000000001')
    expect(replyQuery.eq).toHaveBeenCalledWith('request_id', '60000000-0000-4000-8000-000000000001')
    expect(replyQuery.eq).toHaveBeenCalledWith('person_id', '70000000-0000-4000-8000-000000000001')
    expect(replyQuery.eq).toHaveBeenCalledWith('provider_id', '50000000-0000-4000-8000-000000000001')
    expect(replyQuery.eq).toHaveBeenCalledWith('interaction_type', 'clarification_reply')
  })

  it('heals a conversation-preview failure on an idempotent message replay without creating another message', async () => {
    let messageAttempt = 0
    let previewAttempt = 0
    const select = vi.fn(async () => {
      messageAttempt += 1
      return { data: messageAttempt === 1 ? [{ id: 'message-row' }] : [], error: null }
    })
    const upsert = vi.fn(() => ({ select }))
    const accountFilter = vi.fn(async () => {
      previewAttempt += 1
      return previewAttempt === 1
        ? { error: { message: 'Synthetic preview persistence failure', code: 'P0001' } }
        : { error: null }
    })
    const idFilter = vi.fn(() => ({ eq: accountFilter }))
    const update = vi.fn(() => ({ eq: idFilter }))
    const db = {
      from: vi.fn((table: string) => {
        if (table === 'messages') return { upsert }
        if (table === 'conversations') return { update }
        throw new Error(`Unexpected table: ${table}`)
      }),
    }
    const repository = new SupabaseGate5SeekerReturnRepository(db as never)

    await expect(
      repository.appendConversationMessage({
        conversation,
        messageId: 'wm-internal:g5-return:request:2',
        content: 'Provider accepted your request.',
      })
    ).rejects.toMatchObject({ code: 'P0001' })

    await expect(
      repository.appendConversationMessage({
        conversation,
        messageId: 'wm-internal:g5-return:request:2',
        content: 'Provider accepted your request.',
      })
    ).resolves.toEqual({ created: false })

    expect(upsert).toHaveBeenCalledTimes(2)
    expect(update).toHaveBeenCalledTimes(2)
  })
})
