import { describe, expect, it } from 'vitest'
import { HealthContextAuthorizationPolicy } from './authorization-policy'
import type { HealthContextAuthorization } from './authorization'
import type { PersonId } from '../identity/types'

// Recovered historical scoped-access assertions; synthetic repository only.
describe('recovered delegated authorization', () => {
  function fixture() {
    const grant: HealthContextAuthorization = {
      accountId: 'synthetic-account', personId: 'synthetic-person' as PersonId,
      actorType: 'provider', actorId: 'synthetic-provider',
      purpose: 'clinical_conversation', relationship: 'provider',
      status: 'active', expiresAt: null,
    }
    const request = { ...grant }
    const policy = new HealthContextAuthorizationPolicy({
      async getAuthorization(account, person, role, actor, purpose) {
        return account === grant.accountId && person === grant.personId &&
          role === grant.actorType && actor === grant.actorId &&
          purpose === grant.purpose ? grant : null
      },
    })
    return { grant, request, policy }
  }
  it('admits the exact delegated scope', async () => {
    const { policy, request } = fixture()
    expect(await policy.isAuthorized(request)).toBe(true)
  })
  it('denies mismatched tenant, subject, actor, role and purpose', async () => {
    const { policy, request } = fixture()
    for (const override of [
      { accountId: 'other' }, { personId: 'other' as PersonId },
      { actorId: 'other' }, { actorType: 'caregiver' as const },
      { purpose: 'appointment_booking' as const },
    ]) {
      expect(await policy.isAuthorized({ ...request, ...override })).toBe(false)
    }
  })
  it('denies missing identity and rechecks revocation after admission', async () => {
    const { grant, policy, request } = fixture()
    expect(await policy.isAuthorized({ ...request, actorId: null })).toBe(false)
    expect(await policy.isAuthorized(request)).toBe(true)
    grant.status = 'revoked'
    expect(await policy.isAuthorized(request)).toBe(false)
  })
})
