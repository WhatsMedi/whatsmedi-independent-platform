import { describe, expect, it } from 'vitest'
import { canCreateProviderRequest, decideProviderEligibility, eligibilityReason } from './provider-availability'

const base = { providerId: 'p', serviceId: 's', capability: 'PHARMACY', channel: 'DELIVERY' as const, serviceEnabled: true, providerActive: true, availability: 'AVAILABLE' as const, serviceable: 'SERVICEABLE' as const, freshness: 'CURRENT' as const, provenance: 'fixture' }

describe('provider availability/serviceability contract', () => {
  it('requires both availability and serviceability', () => expect(decideProviderEligibility(base).eligibility).toBe('ELIGIBLE'))
  it('denies unavailable or non-serviceable providers', () => {
    expect(decideProviderEligibility({ ...base, availability: 'UNAVAILABLE' }).eligibility).toBe('NOT_AVAILABLE')
    expect(decideProviderEligibility({ ...base, serviceable: 'NOT_SERVICEABLE' }).eligibility).toBe('NOT_SERVICEABLE')
  })
  it('does not turn stale or unknown into eligible', () => {
    expect(decideProviderEligibility({ ...base, freshness: 'STALE' }).eligibility).toBe('UNKNOWN')
    expect(decideProviderEligibility({ ...base, availability: 'UNKNOWN' }).eligibility).toBe('UNKNOWN')
  })
  it('blocks disabled services', () => expect(decideProviderEligibility({ ...base, serviceEnabled: false }).eligibility).toBe('SERVICE_DISABLED'))
  it('returns explicit reason codes', () => {
    const decision = decideProviderEligibility({ ...base, serviceable: 'NOT_SERVICEABLE' })
    expect(eligibilityReason(decision)).toBe('OUTSIDE_SERVICE_AREA')
    expect(eligibilityReason(decideProviderEligibility({ ...base, capability: '' }))).toBe('WRONG_CAPABILITY')
  })
  it('keeps request gating on the same decision', () => {
    expect(canCreateProviderRequest(decideProviderEligibility(base))).toEqual({ permitted: true, reason: 'ELIGIBLE' })
    expect(canCreateProviderRequest(decideProviderEligibility({ ...base, availability: 'UNKNOWN' }))).toEqual({ permitted: false, reason: 'NO_AVAILABILITY_DATA' })
  })
})
