import {
  canCreateProviderRequest,
  decideProviderEligibility,
  eligibilityReason,
  type ProviderAvailabilityInput,
  type ProviderAvailabilityDecision,
} from './provider-availability'

export type ProviderEligibilityRuntimeResult = Readonly<{
  decision: ProviderAvailabilityDecision
  permitted: boolean
  reason: ReturnType<typeof eligibilityReason>
  recovery: 'REQUEST_CONFIRMATION' | 'REMATCH' | 'NONE'
  evaluatedAt: string
}> 

/** Shared runtime boundary for CareNetwork, Marketplace, requests and assignment checks. */
export function evaluateProviderEligibility(input: ProviderAvailabilityInput): ProviderEligibilityRuntimeResult {
  const decision = decideProviderEligibility(input)
  const gate = canCreateProviderRequest(decision)
  return {
    decision,
    permitted: gate.permitted,
    reason: gate.reason,
    recovery: decision.eligibility === 'UNKNOWN' ? 'REQUEST_CONFIRMATION' : decision.eligibility === 'ELIGIBLE' ? 'NONE' : 'REMATCH',
    evaluatedAt: new Date().toISOString(),
  }
}

export function assignmentEligibilityProvenance(result: ProviderEligibilityRuntimeResult) {
  return {
    providerId: result.decision.providerId,
    serviceId: result.decision.serviceId,
    capability: result.decision.capability,
    channel: result.decision.channel,
    location: result.decision.requestedLocation ?? null,
    requestedTime: result.decision.requestedTime ?? null,
    evaluatedAt: result.evaluatedAt,
    decision: result.decision.eligibility,
    reason: result.reason,
    freshness: result.decision.freshness ?? 'UNKNOWN',
    provenance: result.decision.provenance,
  }
}

export function buildRematchProvenance(input: {
  originalProviderId: string
  recoveryReason: string
  triggerEventId: string
  replacement: ProviderEligibilityRuntimeResult
  triggeredAt?: string
}) {
  return {
    originalProviderId: input.originalProviderId,
    recoveryReason: input.recoveryReason,
    triggerEventId: input.triggerEventId,
    triggeredAt: input.triggeredAt ?? new Date().toISOString(),
    replacementProviderId: input.replacement.decision.providerId,
    replacementDecision: input.replacement.decision.eligibility,
    replacementReason: input.replacement.reason,
    replacementEvaluatedAt: input.replacement.evaluatedAt,
  }
}
