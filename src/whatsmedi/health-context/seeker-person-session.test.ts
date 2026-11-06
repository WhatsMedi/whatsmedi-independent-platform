import { randomUUID } from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'
import { authorizeAccountAccess } from '../operations/account-authorization'
import type { HealthContextPurpose } from './types'
import type { ResolvedSeekerPersonSubject } from './seeker-person-context'
import {
  SeekerPersonSessionError,
  SeekerPersonSessionService,
  type SeekerPersonSessionRepository,
} from './seeker-person-session'

const purpose: HealthContextPurpose = 'care_coordination'

function accountClient(accountId: string) {
  const row = { account_id: accountId, account_role: 'viewer' }
  const maybeSingle = vi.fn(async () => ({ data: row, error: null }))
  const eq = vi.fn(() => ({ eq, maybeSingle }))
  const select = vi.fn(() => ({ eq }))
  return { from: vi.fn(() => ({ select })) }
}

async function actor(accountId: string, userId: string) {
  return authorizeAccountAccess(accountClient(accountId) as never, {
    userId,
    minimumRole: 'viewer',
  })
}

function subject(accountId: string, actorUserId: string, personId = randomUUID()) {
  return {
    accountId,
    actorUserId,
    personId: personId as never,
    relationship: 'self' as const,
    relationshipVersion: 1,
    permittedScopes: [],
    consent: { purpose, status: 'active' as const, expiresAt: null },
    provenance: 'authenticated_seeker_binding' as const,
  } satisfies ResolvedSeekerPersonSubject
}

describe('SeekerPersonSessionService', () => {
  it('issues an opaque handle, never sends a person on resolution, and rechecks returned authority', async () => {
    const accountId = randomUUID()
    const userId = randomUUID()
    const resolved = subject(accountId, userId)
    const repository: SeekerPersonSessionRepository = {
      issue: vi.fn(async ({ expiresAt }) => ({ expiresAt })),
      resolve: vi.fn(async () => resolved),
      revoke: vi.fn(async () => undefined),
    }
    const service = new SeekerPersonSessionService(
      { resolveActiveSubject: vi.fn(async () => resolved) },
      repository,
    )
    const authorization = await actor(accountId, userId)
    const issued = await service.issue(authorization, purpose, `session-${randomUUID()}`)
    expect(SeekerPersonSessionService.isOpaqueHandle(issued.handle)).toBe(true)
    expect((repository.issue as ReturnType<typeof vi.fn>).mock.calls[0][0]).toMatchObject({
      actor: authorization,
      commandKey: expect.stringMatching(/^session-/),
      context: expect.objectContaining({ personId: resolved.personId }),
      sessionHash: expect.stringMatching(/^[a-f0-9]{64}$/),
    })

    const context = await service.resolve(authorization, purpose, issued.handle)
    expect(context.personId).toBe(resolved.personId)
    expect(context.relationshipVersion).toBe(1)
    expect((repository.resolve as ReturnType<typeof vi.fn>).mock.calls[0][0]).toEqual({
      actor: authorization,
      purpose,
      sessionHash: expect.stringMatching(/^[a-f0-9]{64}$/),
    })
    expect(JSON.stringify((repository.resolve as ReturnType<typeof vi.fn>).mock.calls[0][0])).not.toContain('personId')
  })

  it('denies forged handles, foreign actor responses, inactive authority and malformed revocation', async () => {
    const accountId = randomUUID()
    const userId = randomUUID()
    const authorization = await actor(accountId, userId)
    const repository: SeekerPersonSessionRepository = {
      issue: vi.fn(async ({ expiresAt }) => ({ expiresAt })),
      resolve: vi.fn(async () => subject(accountId, randomUUID())),
      revoke: vi.fn(async () => undefined),
    }
    const service = new SeekerPersonSessionService(
      { resolveActiveSubject: vi.fn(async () => null) },
      repository,
    )
    await expect(service.resolve(authorization, purpose, 'forged')).rejects.toBeInstanceOf(SeekerPersonSessionError)
    const validHandle = Buffer.alloc(32, 1).toString('base64url')
    await expect(service.resolve(authorization, purpose, validHandle)).rejects.toMatchObject({
      message: 'Seeker binding provenance mismatch',
    })
    await expect(service.issue(authorization, purpose, 'short')).rejects.toMatchObject({ code: '22023' })
    await expect(service.revoke(authorization, validHandle, '')).rejects.toMatchObject({ code: '22023' })
  })
})
