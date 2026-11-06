import { randomUUID } from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'
import { authorizeAccountAccess } from '../operations/account-authorization'
import {
  SeekerPersonContextService,
  type ResolvedSeekerPersonSubject,
} from '../health-context/seeker-person-context'
import { HealthVaultError, HealthVaultService } from './document-vault'

function accountClient(accountId: string) {
  const row = { account_id: accountId, account_role: 'viewer' }
  const maybeSingle = vi.fn(async () => ({ data: row, error: null }))
  const eq = vi.fn(() => ({ eq, maybeSingle }))
  const select = vi.fn(() => ({ eq }))
  return { from: vi.fn(() => ({ select })) }
}

async function contextFor(
  relationship: 'self' | 'dependant' | 'caregiver' = 'self',
  scopes: ResolvedSeekerPersonSubject['permittedScopes'] = [],
) {
  const accountId = randomUUID()
  const userId = randomUUID()
  const authorization = await authorizeAccountAccess(accountClient(accountId) as never, {
    userId,
    minimumRole: 'viewer',
  })
  const personId = randomUUID() as never
  const context = await new SeekerPersonContextService({
    resolveActiveSubject: async () => ({
      accountId,
      actorUserId: userId,
      personId,
      relationship,
      relationshipVersion: 1,
      permittedScopes: scopes,
      consent: { purpose: 'care_coordination', status: 'active', expiresAt: null },
      provenance:
        relationship === 'caregiver'
          ? 'caregiver_grant'
          : 'authenticated_seeker_binding',
    }),
  }).resolve(authorization, 'care_coordination')
  return { context, personId, authorization }
}

describe('HealthVault seeker person context boundary', () => {
  it('derives registration subject from the trusted context and ignores any raw person selector', async () => {
    const { context, personId, authorization } = await contextFor()
    const repository = {
      apply: vi.fn(async () => ({ documentId: randomUUID(), versionId: randomUUID(), replayed: false })),
      read: vi.fn(),
    }
    const vault = new HealthVaultService(repository)
    await vault.registerForSeeker(context, {
      commandKey: 'seeker-context-register-1',
      documentType: 'report',
      title: 'Synthetic document',
      storageKey: `health-vault/${authorization.accountId}/${personId}/${randomUUID()}`,
      sha256: 'a'.repeat(64),
      mimeType: 'application/pdf',
      byteSize: 1024,
    })

    expect(repository.apply).toHaveBeenCalledWith(
      authorization,
      'seeker-context-register-1',
      'register',
      expect.objectContaining({ personId }),
    )
    await expect(
      vault.readForSeeker({
        ...context,
        personId: randomUUID() as never,
      }),
    ).rejects.toThrow('Server-derived seeker person context required')
  })

  it('permits a caregiver read only with the exact report scope and never a caregiver registration', async () => {
    const allowed = await contextFor('caregiver', ['VIEW_REPORTS'])
    const denied = await contextFor('caregiver', ['VIEW_HEALTH_RECORDS'])
    const repository = {
      apply: vi.fn(),
      read: vi.fn(async () => ({
        documents: [], versions: [], pages: [], extractions: [], findings: [], corrections: [],
      })),
    }
    const vault = new HealthVaultService(repository)
    await expect(vault.readForSeeker(allowed.context)).resolves.toMatchObject({ documents: [] })
    expect(repository.read).toHaveBeenCalledWith(allowed.authorization, allowed.personId)
    await expect(vault.readForSeeker(denied.context)).rejects.toMatchObject({
      code: '42501',
    } satisfies Partial<HealthVaultError>)
    await expect(
      vault.registerForSeeker(allowed.context, {
        commandKey: 'caregiver-register-denied',
        documentType: 'report',
        title: 'Synthetic document',
        storageKey: `health-vault/${allowed.authorization.accountId}/${allowed.personId}/${randomUUID()}`,
        sha256: 'b'.repeat(64),
        mimeType: 'application/pdf',
        byteSize: 1024,
      }),
    ).rejects.toMatchObject({ code: '42501' } satisfies Partial<HealthVaultError>)
  })
})
