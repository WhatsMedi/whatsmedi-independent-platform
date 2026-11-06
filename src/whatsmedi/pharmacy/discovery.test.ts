import { describe, expect, it } from 'vitest'
import { canManageSavedPharmacy, eligiblePharmacies, smartMatch } from './discovery'

const candidates = [
  { providerId: 'a', accountId: 'tenant-a', name: 'Alpha Pharmacy', verified: true, active: true, serviceActive: true, locality: 'Greater Noida West', pickup: true, delivery: true, serviceable: true, preferred: true },
  { providerId: 'b', accountId: 'tenant-a', name: 'Blocked Pharmacy', verified: false, active: true, serviceActive: true, locality: 'Greater Noida West', pickup: true, delivery: true, serviceable: true },
  { providerId: 'c', accountId: 'tenant-b', name: 'Foreign Pharmacy', verified: true, active: true, serviceActive: true, locality: 'Greater Noida West', pickup: true, delivery: true, serviceable: true },
] as const

describe('Pharmacy discovery contract', () => {
  it('excludes foreign, unverified and otherwise ineligible pharmacies', () => {
    expect(eligiblePharmacies([...candidates], 'tenant-a').map((item) => item.providerId)).toEqual(['a'])
  })
  it('returns explainable Smart Match ordering without fabricated signals', () => {
    const result = smartMatch([...candidates], 'tenant-a')
    expect(result[0]?.providerId).toBe('a')
    expect(result[0]?.reasons).toContain('preferred Pharmacy')
    expect(result[0]?.reasons).not.toContain('best Pharmacy' as never)
  })
  it('restricts saved Pharmacy management to the owning account', () => {
    const relationship = { accountId: 'tenant-a', personId: 'person-a', providerId: 'a', preferred: true, source: 'seeker_explicit' as const }
    expect(canManageSavedPharmacy('tenant-a', relationship)).toBe(true)
    expect(canManageSavedPharmacy('tenant-b', relationship)).toBe(false)
  })
})
