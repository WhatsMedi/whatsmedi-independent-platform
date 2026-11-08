export type ProviderServiceChannel = 'FACILITY' | 'HOME' | 'DELIVERY' | 'REMOTE' | 'PICKUP' | 'EMERGENCY'
export type ProviderEligibility = 'ELIGIBLE' | 'NOT_SERVICEABLE' | 'NOT_AVAILABLE' | 'SERVICE_DISABLED' | 'WRONG_CAPABILITY' | 'UNKNOWN'

export type ProviderAvailabilityInput = Readonly<{
  providerId: string
  serviceId: string
  capability: string
  channel: ProviderServiceChannel
  requestedLocation?: Readonly<{ source: 'REQUEST' | 'RECIPIENT' | 'PROFILE'; value: string }> | null
  requestedTime?: Readonly<{ source: 'REQUEST' | 'DEFAULT'; startsAt?: string; endsAt?: string }> | null
  serviceEnabled: boolean
  providerActive: boolean
  availability: 'AVAILABLE' | 'UNAVAILABLE' | 'UNKNOWN'
  serviceable: 'SERVICEABLE' | 'NOT_SERVICEABLE' | 'UNKNOWN'
  effectiveAt?: string | null
  freshness?: 'CURRENT' | 'STALE' | 'UNKNOWN'
  reason?: string | null
  provenance: string
}>

export type ProviderAvailabilityDecision = Readonly<ProviderAvailabilityInput & { eligibility: ProviderEligibility }>

export type ProviderEligibilityReason = 'OUTSIDE_SERVICE_AREA' | 'SERVICE_INACTIVE' | 'PROVIDER_INACTIVE' | 'NO_SUPPORTED_CHANNEL' | 'NO_AVAILABILITY_DATA' | 'SCHEDULE_UNAVAILABLE' | 'WRONG_CAPABILITY' | 'ELIGIBLE'

export function decideProviderEligibility(input: ProviderAvailabilityInput): ProviderAvailabilityDecision {
  let eligibility: ProviderEligibility = 'UNKNOWN'
  if (!input.providerActive) eligibility = 'SERVICE_DISABLED'
  else if (!input.serviceEnabled) eligibility = 'SERVICE_DISABLED'
  else if (input.capability.trim().length === 0) eligibility = 'WRONG_CAPABILITY'
  else if (input.freshness === 'STALE' || input.freshness === 'UNKNOWN' || input.availability === 'UNKNOWN' || input.serviceable === 'UNKNOWN') eligibility = 'UNKNOWN'
  else if (input.serviceable === 'NOT_SERVICEABLE') eligibility = 'NOT_SERVICEABLE'
  else if (input.availability === 'UNAVAILABLE') eligibility = 'NOT_AVAILABLE'
  else if (input.availability === 'AVAILABLE' && input.serviceable === 'SERVICEABLE') eligibility = 'ELIGIBLE'
  return { ...input, eligibility }
}

export function eligibilityReason(decision: ProviderAvailabilityDecision): ProviderEligibilityReason {
  if (decision.eligibility === 'ELIGIBLE') return 'ELIGIBLE'
  if (decision.eligibility === 'WRONG_CAPABILITY') return 'WRONG_CAPABILITY'
  if (decision.eligibility === 'SERVICE_DISABLED') return decision.providerActive ? 'SERVICE_INACTIVE' : 'PROVIDER_INACTIVE'
  if (decision.eligibility === 'NOT_SERVICEABLE') return 'OUTSIDE_SERVICE_AREA'
  if (decision.eligibility === 'NOT_AVAILABLE') return 'SCHEDULE_UNAVAILABLE'
  return 'NO_AVAILABILITY_DATA'
}

export function canCreateProviderRequest(decision: ProviderAvailabilityDecision): { permitted: boolean; reason: ProviderEligibilityReason } {
  const reason = eligibilityReason(decision)
  return { permitted: decision.eligibility === 'ELIGIBLE', reason }
}
