import { randomUUID } from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'
import { authorizeAccountAccess } from '../operations/account-authorization'
import type { ResolvedSeekerPersonSubject } from './seeker-person-context'
import type { HealthContextPurpose } from './types'
import {
  SeekerPersonProvisioningError,
  SeekerPersonProvisioningService,
  type SeekerPersonProvisioningRepository,
} from './seeker-person-provisioning'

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

function subject(
  accountId: string,
  actorUserId: string,
  relationship: ResolvedSeekerPersonSubject['relationship'] = 'self',
): ResolvedSeekerPersonSubject {
  return {
    accountId,
    actorUserId,
    personId: randomUUID() as never,
    relationship,
    relationshipVersion: 1,
    permittedScopes: relationship === 'caregiver' ? ['VIEW_HEALTH_RECORDS'] : [],
    consent: { purpose, status: 'active', expiresAt: null },
    provenance: relationship === 'caregiver' ? 'caregiver_grant' : 'authenticated_seeker_binding',
  }
}

describe('SeekerPersonProvisioningService', () => {
  it('provisions a server-derived canonical self context with explicit consent version only', async () => {
    const accountId = randomUUID()
    const userId = randomUUID()
    const authorization = await actor(accountId, userId)
    const self = subject(accountId, userId)
    const repository: SeekerPersonProvisioningRepository = {
      provisionSelf: vi.fn(async () => self),
      issueSelection: vi.fn(async ({ expiresAt }) => ({ expiresAt })),
      resolveSelection: vi.fn(async () => null),
    }
    const service = new SeekerPersonProvisioningService(
      { listAuthorizedSubjects: vi.fn(async () => []) },
      repository,
    )
    const context = await service.provisionSelf(
      authorization,
      purpose,
      `provision-${randomUUID()}`,
      'privacy-v1',
    )
    expect(context.personId).toBe(self.personId)
    expect(context.relationshipVersion).toBe(1)
    expect(repository.provisionSelf).toHaveBeenCalledWith({
      actor: authorization,
      purpose,
      commandKey: expect.stringMatching(/^provision-/),
      consentVersion: 'privacy-v1',
    })
    await expect(
      service.provisionSelf(authorization, purpose, `provision-${randomUUID()}`, ''),
    ).rejects.toMatchObject({ code: '22023' })
  })

  it('returns opaque handles only and resolves them without client-supplied UUIDs', async () => {
    const accountId = randomUUID()
    const userId = randomUUID()
    const authorization = await actor(accountId, userId)
    const dependant = subject(accountId, userId, 'dependant')
    const caregiver = subject(accountId, userId, 'caregiver')
    const repository: SeekerPersonProvisioningRepository = {
      provisionSelf: vi.fn(async () => dependant),
      issueSelection: vi.fn(async ({ expiresAt }) => ({ expiresAt })),
      resolveSelection: vi.fn(async () => dependant),
    }
    const listing = { listAuthorizedSubjects: vi.fn(async () => [dependant, caregiver]) }
    const service = new SeekerPersonProvisioningService(listing, repository)
    const selections = await service.list(authorization, purpose, `selection-${randomUUID()}`)

    expect(selections).toHaveLength(2)
    expect(selections.map((choice) => choice.handle)).toEqual([
      expect.stringMatching(/^[A-Za-z0-9_-]{43}$/),
      expect.stringMatching(/^[A-Za-z0-9_-]{43}$/),
    ])
    expect(JSON.stringify(selections)).not.toContain(dependant.personId)
    expect(JSON.stringify(selections)).not.toContain(caregiver.personId)
    expect(listing.listAuthorizedSubjects).toHaveBeenCalledWith({
      accountId,
      authenticatedUserId: userId,
      purpose,
    })
    expect(repository.issueSelection).toHaveBeenCalledTimes(2)

    const context = await service.select(authorization, purpose, selections[0].handle)
    expect(context.personId).toBe(dependant.personId)
    expect(repository.resolveSelection).toHaveBeenCalledWith({
      actor: authorization,
      purpose,
      handleHash: expect.stringMatching(/^[a-f0-9]{64}$/),
    })
    expect(JSON.stringify((repository.resolveSelection as ReturnType<typeof vi.fn>).mock.calls[0][0])).not.toContain('personId')
  })

  it('denies forged/raw UUID handles and foreign or revoked repository results', async () => {
    const accountId = randomUUID()
    const userId = randomUUID()
    const authorization = await actor(accountId, userId)
    const foreign = subject(accountId, randomUUID())
    const repository: SeekerPersonProvisioningRepository = {
      provisionSelf: vi.fn(async () => foreign),
      issueSelection: vi.fn(async ({ expiresAt }) => ({ expiresAt })),
      resolveSelection: vi.fn(async () => foreign),
    }
    const service = new SeekerPersonProvisioningService(
      { listAuthorizedSubjects: vi.fn(async () => []) },
      repository,
    )
    await expect(service.select(authorization, purpose, randomUUID())).rejects.toBeInstanceOf(SeekerPersonProvisioningError)
    await expect(service.select(authorization, purpose, Buffer.alloc(32, 1).toString('base64url'))).rejects.toThrow(
      'Seeker binding provenance mismatch',
    )
    ;(repository.resolveSelection as ReturnType<typeof vi.fn>).mockResolvedValueOnce(null)
    await expect(service.select(authorization, purpose, Buffer.alloc(32, 2).toString('base64url'))).rejects.toMatchObject({
      message: 'Active seeker subject selection required',
    })
  })
})
