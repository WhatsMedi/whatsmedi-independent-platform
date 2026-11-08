import { describe, expect, it } from 'vitest'
import { assignmentEligibilityProvenance, evaluateProviderEligibility } from './provider-eligibility-runtime'

const base = { providerId: 'provider-a', serviceId: 'service-1', capability: 'DOCTOR', channel: 'FACILITY' as const, serviceEnabled: true, providerActive: true, availability: 'AVAILABLE' as const, serviceable: 'SERVICEABLE' as const, requestedLocation: { source: 'REQUEST' as const, value: 'facility-1' }, freshness: 'CURRENT' as const, provenance: 'assignment-fixture' }

describe('eligibility assignment/rematch source proof', () => {
  it('preserves assignment-time provenance and evaluates a replacement independently', () => {
    const assigned = evaluateProviderEligibility(base)
    expect(assigned.permitted).toBe(true)
    const history = assignmentEligibilityProvenance(assigned)
    const replacement = evaluateProviderEligibility({ ...base, providerId: 'provider-b' })
    expect(replacement.permitted).toBe(true)
    expect(history.providerId).toBe('provider-a')
    expect(history.decision).toBe('ELIGIBLE')
  })

  it('does not silently assign an unknown or disabled replacement', () => {
    expect(evaluateProviderEligibility({ ...base, providerId: 'provider-b', availability: 'UNKNOWN' }).permitted).toBe(false)
    expect(evaluateProviderEligibility({ ...base, providerId: 'provider-b', serviceEnabled: false }).permitted).toBe(false)
  })
})
