/**
 * WM-GEO-006: WhatsMedi HealthMap capability catalogue.
 * A catalogue is a schema and scope registry, NOT evidence of an operational integration.
 * All features are disabled by default and require independent release gates.
 */
export const HEALTHMAP_CAPABILITIES = [
  "seeker_needs", "disease_profiles", "provider_supply", "access_gaps",
  "care_journeys", "verified_outcomes", "capacity_forecasting", "care_matching",
  "family_health", "preventive_screening", "disease_pathways", "emergency_network",
  "medication_diagnostic_access", "provider_recruitment", "health_equity",
  "clinical_safety", "public_health_signals", "provider_value_ledger",
  "ai_agent_observability", "public_health_research",
] as const;

export type HealthMapCapability = typeof HEALTHMAP_CAPABILITIES[number];
export type CapabilityReleaseState = "disabled" | "sandbox" | "internal" | "public";
export type CapabilityGate = {
  capability: HealthMapCapability;
  state: CapabilityReleaseState;
  sourceContractVerified: boolean;
  authorisationReviewed: boolean;
  privacyReviewed: boolean;
  safetyReviewed: boolean;
  regressionPassed: boolean;
};

export function canExposeHealthMapCapability(
  gate: CapabilityGate,
  audience: "public" | "provider" | "operator",
): boolean {
  if (!HEALTHMAP_CAPABILITIES.includes(gate.capability)) return false;
  if (!gate.sourceContractVerified || !gate.authorisationReviewed ||
      !gate.privacyReviewed || !gate.safetyReviewed || !gate.regressionPassed) return false;
  if (audience === "public") return gate.state === "public";
  if (audience === "provider") return gate.state === "internal" || gate.state === "public";
  return gate.state === "internal" || gate.state === "public";
}

export const DEFAULT_HEALTHMAP_GATES: readonly CapabilityGate[] = HEALTHMAP_CAPABILITIES.map((capability) => ({
  capability, state: "disabled", sourceContractVerified: false,
  authorisationReviewed: false, privacyReviewed: false,
  safetyReviewed: false, regressionPassed: false,
}));

