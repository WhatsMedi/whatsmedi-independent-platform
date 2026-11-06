import { randomUUID } from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'
import { authorizeAccountAccess } from '../operations/account-authorization'
import type { HealthContextPurpose } from './types'
import {
  isTrustedSeekerPersonContext,
  SeekerPersonContextError,
  SeekerPersonContextService,
  seekerPersonContextAllows,
  type ResolvedSeekerPersonSubject,
} from './seeker-person-context'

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

function subject(overrides: Partial<ResolvedSeekerPersonSubject> = {}) {
  const accountId = overrides.accountId ?? randomUUID()
  const actorUserId = overrides.actorUserId ?? randomUUID()
  return {
    accountId,
    actorUserId,
    personId: randomUUID() as never,
    relationship: 'self' as const,
    relationshipVersion: 1,
    permittedScopes: [],
    consent: { purpose, status: 'active' as const, expiresAt: null },
    provenance: 'authenticated_seeker_binding' as const,
    ...overrides,
  } satisfies ResolvedSeekerPersonSubject
}

describe('SeekerPersonContextService', () => {
  it('creates a frozen, server-branded person context without accepting a caller-selected person', async () => {
    const accountId = randomUUID()
    const userId = randomUUID()
    const resolved = subject({ accountId, actorUserId: userId })
    const repository = {
      resolveActiveSubject: vi.fn(async () => resolved),
    }
    const context = await new SeekerPersonContextService(repository).resolve(
      await actor(accountId, userId),
      purpose,
    )

    expect(repository.resolveActiveSubject).toHaveBeenCalledWith({
      accountId,
      authenticatedUserId: userId,
      purpose,
    })
    expect(context.personId).toBe(resolved.personId)
    expect(context.relationshipVersion).toBe(1)
    expect(context.familyBoundary).toEqual({
      kind: 'account_person',
      accountId,
      personId: resolved.personId,
    })
    expect(Object.isFrozen(context)).toBe(true)
    expect(isTrustedSeekerPersonContext(context)).toBe(true)
    expect(
      isTrustedSeekerPersonContext({
        ...context,
        personId: randomUUID(),
      }),
    ).toBe(false)
  })

  it('denies foreign account/actor bindings, revoked or expired consent, and forged caregiver provenance', async () => {
    const accountId = randomUUID()
    const userId = randomUUID()
    const authorization = await actor(accountId, userId)
    const scenarios: Array<Partial<ResolvedSeekerPersonSubject>> = [
      { accountId: randomUUID() },
      { actorUserId: randomUUID() },
      { consent: { purpose, status: 'revoked', expiresAt: null } },
      { relationshipVersion: 0 },
      { relationshipVersion: 1.5 },
      {
        consent: {
          purpose,
          status: 'active',
          expiresAt: new Date(Date.now() - 1_000).toISOString(),
        },
      },
      { relationship: 'caregiver', provenance: 'authenticated_seeker_binding' },
    ]

    for (const override of scenarios) {
      const repository = {
        resolveActiveSubject: vi.fn(async () =>
          subject({ accountId, actorUserId: userId, ...override }),
        ),
      }
      await expect(
        new SeekerPersonContextService(repository).resolve(authorization, purpose),
      ).rejects.toBeInstanceOf(SeekerPersonContextError)
    }
  })

  it('allows only exact durable caregiver scopes and rejects a forged plain context', async () => {
    const accountId = randomUUID()
    const userId = randomUUID()
    const repository = {
      resolveActiveSubject: vi.fn(async () =>
        subject({
          accountId,
          actorUserId: userId,
          relationship: 'caregiver',
          provenance: 'caregiver_grant',
          permittedScopes: ['VIEW_REPORTS'],
        }),
      ),
    }
    const context = await new SeekerPersonContextService(repository).resolve(
      await actor(accountId, userId),
      purpose,
    )
    expect(seekerPersonContextAllows(context, 'VIEW_REPORTS')).toBe(true)
    expect(seekerPersonContextAllows(context, 'VIEW_HEALTH_RECORDS')).toBe(false)
    expect(() =>
      seekerPersonContextAllows(
        {
          ...context,
          permittedScopes: ['VIEW_HEALTH_RECORDS'],
        },
        'VIEW_HEALTH_RECORDS',
      ),
    ).toThrow('Server-derived seeker person context required')
  })
})
