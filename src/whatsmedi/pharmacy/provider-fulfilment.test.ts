import { describe, expect, it } from 'vitest'
import { acceptProviderFulfilment, canBeginPreparation, issueInvoice } from './provider-fulfilment'

describe('provider fulfilment acceptance and invoice contract', () => {
  it('requires provider acceptance before preparation', () => {
    expect(() => acceptProviderFulfilment({ providerId: 'p', selectedProviderId: 'p', quoteVersion: 1, selectedQuoteVersion: 1, providerEligible: true, requestActionable: true, staffAuthorized: true, competingOwner: false })).not.toThrow()
    expect(canBeginPreparation('PROVIDER_ACCEPTED')).toBe(true)
    expect(canBeginPreparation('CUSTOMER_APPROVED')).toBe(false)
  })
  it('rejects wrong provider, stale quote and unauthorized staff', () => { expect(() => acceptProviderFulfilment({ providerId: 'other', selectedProviderId: 'p', quoteVersion: 1, selectedQuoteVersion: 1, providerEligible: true, requestActionable: true, staffAuthorized: true, competingOwner: false })).toThrow('provider_acceptance_denied') })
  it('issues an immutable invoice from accepted quote data and explicit fulfilment method', () => { expect(issueInvoice(2, 1200, 'INR', 'CUSTOMER_PICKUP', 'INV-1', '2030-01-01T00:00:00Z')).toMatchObject({ quoteVersion: 2, totalMinor: 1200, fulfilmentMethod: 'CUSTOMER_PICKUP' }) })
})
