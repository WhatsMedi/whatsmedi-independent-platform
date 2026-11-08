import { describe, expect, it } from 'vitest'
import { assignmentEligibilityProvenance, buildRematchProvenance, evaluateProviderEligibility } from './provider-eligibility-runtime'

const input = { providerId: 'p', serviceId: 's', capability: 'PHARMACY', channel: 'DELIVERY' as const, serviceEnabled: true, providerActive: true, availability: 'AVAILABLE' as const, serviceable: 'SERVICEABLE' as const, freshness: 'CURRENT' as const, provenance: 'request-fixture' }

describe('runtime eligibility boundary', () => {
  it('returns one decision for assignment and request gating', () => {
    const result = evaluateProviderEligibility(input)
    expect(result.permitted).toBe(true)
    expect(assignmentEligibilityProvenance(result)).toMatchObject({ decision: 'ELIGIBLE', providerId: 'p', serviceId: 's' })
  })
  it('does not auto-assign unknown availability', () => {
    const result = evaluateProviderEligibility({ ...input, availability: 'UNKNOWN' })
    expect(result).toMatchObject({ permitted: false, reason: 'NO_AVAILABILITY_DATA', recovery: 'REQUEST_CONFIRMATION' })
  })
  it('preserves explicit rematch provenance', () => {
    const replacement = evaluateProviderEligibility({ ...input, providerId: 'provider-b' })
    expect(buildRematchProvenance({ originalProviderId: 'provider-a', recoveryReason: 'DECLINED', triggerEventId: 'event-1', replacement })).toMatchObject({ originalProviderId: 'provider-a', replacementProviderId: 'provider-b', triggerEventId: 'event-1' })
  })
})
