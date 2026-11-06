import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({
  requireOperator: vi.fn(),
  seekerClarificationReply: vi.fn(),
}))

vi.mock('@/whatsmedi/operations/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/whatsmedi/operations/auth')>()),
  requireOperator: h.requireOperator,
}))
vi.mock('@/whatsmedi/carenetwork/service', () => ({
  seekerClarificationReply: h.seekerClarificationReply,
}))

import { UnauthorizedError } from '@/lib/auth/account'
import { OperationalError } from '@/whatsmedi/operations/service'
import { POST } from './route'

const accountId = '10000000-0000-4000-8000-000000000001'
const userId = '20000000-0000-4000-8000-000000000001'
const requestId = '30000000-0000-4000-8000-000000000001'
const clarificationId = '40000000-0000-4000-8000-000000000001'
const actor = {
  db: { rpc: vi.fn() },
  authorization: { accountId, userId, role: 'owner' },
}

function reply(body: Record<string, unknown>, headers: HeadersInit = { 'idempotency-key': 'synthetic-clarification-reply-key' }) {
  return POST(
    new Request(`https://preview.whatsmedi.example/api/seeker/requests/${requestId}/clarification`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ requestId }) }
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  h.requireOperator.mockResolvedValue(actor)
  h.seekerClarificationReply.mockResolvedValue({ requestId, state: 'reserved', version: 3 })
})

describe('seeker clarification reply HTTP connector', () => {
  it('uses only server-derived actor/account and preserves the durable interaction reference', async () => {
    const response = await reply({ clarificationId, version: 2, reply: 'Synthetic reply' })

    expect(response.status).toBe(200)
    expect(h.requireOperator).toHaveBeenCalledWith(expect.any(Request))
    expect(h.seekerClarificationReply).toHaveBeenCalledWith(actor.db, actor.authorization, {
      requestId,
      key: 'synthetic-clarification-reply-key',
      version: 2,
      clarificationId,
      reply: 'Synthetic reply',
    })
  })

  it('rejects API keys, forged identity, malformed input, stale request, and foreign conversation before or at the authority boundary', async () => {
    const apiKey = await reply(
      { clarificationId, version: 2, reply: 'Synthetic reply' },
      { authorization: 'Bearer synthetic', 'idempotency-key': 'synthetic-clarification-reply-key' }
    )
    expect(apiKey.status).toBe(403)
    expect(h.requireOperator).not.toHaveBeenCalled()

    const forged = await reply({ clarificationId, version: 2, reply: 'Synthetic', actorId: userId })
    expect(forged.status).toBe(400)
    expect(h.seekerClarificationReply).not.toHaveBeenCalled()

    const malformed = await reply({ clarificationId: 'not-a-uuid', version: 0, reply: '' })
    expect(malformed.status).toBe(400)

    h.seekerClarificationReply.mockRejectedValueOnce(new OperationalError('Stale request', '23505'))
    expect((await reply({ clarificationId, version: 2, reply: 'Synthetic' })).status).toBe(409)
    h.seekerClarificationReply.mockRejectedValueOnce(
      new OperationalError('Seeker conversation ownership required', '42501')
    )
    expect((await reply({ clarificationId, version: 2, reply: 'Synthetic' })).status).toBe(403)

    h.requireOperator.mockRejectedValueOnce(new UnauthorizedError('Authenticated actor required'))
    expect((await reply({ clarificationId, version: 2, reply: 'Synthetic' })).status).toBe(401)
  })
})
