import { describe, expect, it } from 'vitest'
import { savePharmacy, setPreferred, removeSaved } from './relationship'
import type { PharmacyDiscoveryCandidate } from './discovery'

const candidate = (providerId: string): PharmacyDiscoveryCandidate => ({ providerId, accountId: 'a', name: providerId, verified: true, active: true, serviceActive: true, locality: 'Greater Noida West', pickup: true, delivery: true, serviceable: true })

describe('seeker Pharmacy relationship contract', () => {
  it('saves idempotently and replaces the preferred Pharmacy atomically', () => {
    let rows = savePharmacy([], candidate('p1'), 'a', 'person')
    rows = savePharmacy(rows, candidate('p1'), 'a', 'person')
    rows = savePharmacy(rows, candidate('p2'), 'a', 'person')
    rows = setPreferred(rows, 'a:person:p1', 'a')
    rows = setPreferred(rows, 'a:person:p2', 'a')
    expect(rows.filter((row) => row.preferred)).toHaveLength(1)
    expect(rows.find((row) => row.id === 'a:person:p1')?.state).toBe('SAVED')
    expect(rows.find((row) => row.id === 'a:person:p2')?.state).toBe('PREFERRED')
  })
  it('denies foreign or ineligible saves and preserves removed history', () => {
    expect(() => savePharmacy([], { ...candidate('p1'), accountId: 'b' }, 'a', 'person')).toThrow('pharmacy_ineligible')
    expect(() => savePharmacy([], { ...candidate('p1'), verified: false }, 'a', 'person')).toThrow('pharmacy_ineligible')
    const rows = removeSaved(setPreferred(savePharmacy([], candidate('p1'), 'a', 'person'), 'a:person:p1', 'a'), 'a:person:p1', 'a')
    expect(rows[0]?.state).toBe('REMOVED')
  })
})
