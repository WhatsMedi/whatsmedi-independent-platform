import { describe, expect, it } from 'vitest'
import { compareQuotes, createBoundedInvitations } from './marketplace-responses'

const candidate = (providerId: string, accountId = 'a', active = true) => ({ providerId, accountId, name: providerId, verified: true, active, serviceActive: true, locality: 'Greater Noida West', pickup: true, delivery: true, serviceable: true })

describe('bounded Pharmacy marketplace responses', () => {
  it('invites at most three eligible unique Pharmacies', () => {
    const rows = createBoundedInvitations('request-1', [candidate('a'), candidate('a'), candidate('b'), candidate('c'), candidate('d'), candidate('inactive', 'a', false), candidate('foreign', 'b')], 'a')
    expect(rows.map((row) => row.providerId)).toEqual(['a', 'b', 'c'])
    expect(rows.every((row) => row.state === 'INVITED')).toBe(true)
  })
  it('rejects an uncontrolled invitation bound', () => { expect(() => createBoundedInvitations('request-1', [candidate('a')], 'a', 4)).toThrow('invitation_limit_invalid') })
  it('compares provider-confirmed outcomes without inventing stock or ranking claims', () => {
    const rows = compareQuotes([{ providerId: 'a', pharmacyName: 'A', availability: 'FULLY_AVAILABLE', totalMinor: 1000, currency: 'INR', reasons: ['serves your locality'], expiresAt: '2030-01-01T00:00:00Z' }, { providerId: 'b', pharmacyName: 'B', availability: 'PARTIALLY_AVAILABLE', reasons: ['supports pickup'] }], new Date('2029-01-01T00:00:00Z'))
    expect(rows).toHaveLength(2)
    expect(rows[0]?.reasons).toContain('quote currently valid')
    expect(rows.map((row) => row.reasons.join(' ')).join(' ')).not.toMatch(/best|cheapest|fastest/i)
  })
})
