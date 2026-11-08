import { describe, expect, it, vi } from 'vitest'
import { getSeekerContinuitySnapshot } from './seeker-continuity-service'

vi.mock('@/lib/auth/seeker', () => ({ requireAuthenticatedSeeker: vi.fn(async () => ({ authUserId: 'u1', accountId: 'a1', personId: 'p1' })) }))

describe('authenticated seeker continuity service', () => {
  it('derives from the authenticated person and preserves source provenance', async () => {
    const snapshot = await getSeekerContinuitySnapshot(async (seeker) => [{ id: 'request-1', kind: 'request', title: 'Provider response', state: 'now', sourceType: 'SERVICE_REQUEST', sourceId: 'request-1', recordedAt: '2026-11-07T00:00:00Z', actionable: true, provenance: `account:${seeker.accountId}`, priority: 10 }], '2026-11-07T01:00:00Z')
    expect(snapshot.personId).toBe('p1')
    expect(snapshot.now[0]).toMatchObject({ id: 'request-1', sourceType: 'SERVICE_REQUEST', provenance: 'account:a1' })
  })
})
