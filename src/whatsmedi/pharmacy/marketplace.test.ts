import { describe, expect, it } from 'vitest'
import { choosePharmacyForRequest, requestFirstAvailabilityLabel } from './marketplace'

const candidate = (providerId: string, accountId = 'account-a') => ({ providerId, accountId, name: providerId, verified: true, active: true, serviceActive: true, locality: 'Greater Noida West', pickup: true, delivery: true, serviceable: true })

describe('request-first Pharmacy marketplace handoff', () => {
  it.each(['FIND', 'MARKETPLACE', 'SMART_MATCH', 'MY_PHARMACY'] as const)('uses the same canonical handoff for %s', (source) => {
    expect(choosePharmacyForRequest([candidate('provider-a')], 'provider-a', 'account-a', source)).toEqual({ providerId: 'provider-a', accountId: 'account-a', locality: 'Greater Noida West', source })
  })
  it('revalidates eligibility and rejects foreign or inactive providers', () => {
    expect(() => choosePharmacyForRequest([candidate('provider-a', 'account-b')], 'provider-a', 'account-a', 'FIND')).toThrow('pharmacy_selection_denied')
    expect(() => choosePharmacyForRequest([{ ...candidate('provider-a'), active: false }], 'provider-a', 'account-a', 'SMART_MATCH')).toThrow('pharmacy_selection_denied')
  })
  it('does not claim stock before Pharmacy confirmation', () => {
    expect(requestFirstAvailabilityLabel()).toBe('availability_pending_pharmacy_confirmation')
  })
})
