import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({
  requireOperator: vi.fn(),
  readGate5SeekerStatus: vi.fn(),
}))

vi.mock('@/whatsmedi/operations/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/whatsmedi/operations/auth')>()),
  requireOperator: h.requireOperator,
}))
vi.mock('@/whatsmedi/carenetwork/seeker-return-supabase', () => ({
  readGate5SeekerStatus: h.readGate5SeekerStatus,
}))

import { UnauthorizedError } from '@/lib/auth/account'
import { OperationalError } from '@/whatsmedi/operations/service'
import { GET } from './route'

const accountId = '10000000-0000-4000-8000-000000000001'
const userId = '20000000-0000-4000-8000-000000000001'
const requestId = '30000000-0000-4000-8000-000000000001'
const actor = {
  db: { from: vi.fn() },
  authorization: { accountId, userId, role: 'owner' },
}

function read(id = requestId) {
  return GET(new Request(`https://preview.whatsmedi.example/api/seeker/requests/${id}`), {
    params: Promise.resolve({ requestId: id }),
  })
}

beforeEach(() => {
  vi.clearAllMocks()
  h.requireOperator.mockResolvedValue(actor)
  h.readGate5SeekerStatus.mockResolvedValue({
    requestId,
    state: 'accepted',
    healthMap: [],
  })
})

describe('seeker provider-request status HTTP connector', () => {
  it('uses the server-derived actor and returns only the owned durable request state', async () => {
    const response = await read()

    expect(response.status).toBe(200)
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(h.requireOperator).toHaveBeenCalledWith(expect.any(Request), false)
    expect(h.readGate5SeekerStatus).toHaveBeenCalledWith(
      actor.db,
      actor.authorization,
      requestId
    )
  })

  it('rejects malformed ids before reading and rejects unauthenticated or foreign seek requests', async () => {
    const malformed = await read('not-a-uuid')
    expect(malformed.status).toBe(400)
    expect(h.readGate5SeekerStatus).not.toHaveBeenCalled()

    h.requireOperator.mockRejectedValueOnce(new UnauthorizedError('Authenticated actor required'))
    const unauthenticated = await read()
    expect(unauthenticated.status).toBe(401)

    h.readGate5SeekerStatus.mockRejectedValueOnce(
      new OperationalError('Seeker request unavailable', '42501')
    )
    const foreign = await read()
    expect(foreign.status).toBe(403)
  })
})
