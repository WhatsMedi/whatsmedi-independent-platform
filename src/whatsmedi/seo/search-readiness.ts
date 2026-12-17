/** Release controls for external search and analytics. All integrations remain inert until approved. */
export const OAI_SEARCH_CRAWLER_ENABLED = false;
export const LIVE_ANALYTICS_ENABLED = false;

export const EARLY_ACCESS_EVENT_TAXONOMY = [
  "early_access_view",
  "early_access_start",
  "early_access_submit_attempt",
  "early_access_submit_success",
  "early_access_submit_error",
] as const;

/** Consent-safe public growth events. Payloads contain context only, never clinical text or identity. */
export const PUBLIC_PLG_EVENT_TAXONOMY = [
  "homepage_view",
  "whatsapp_handoff_click",
  "web_registration_started",
  "first_value_activation",
] as const;
export type PublicPlgEventName = (typeof PUBLIC_PLG_EVENT_TAXONOMY)[number];
export type PublicPlgEvent = Readonly<{
  name: PublicPlgEventName;
  surface: "homepage" | "journey" | "signup" | "whatsapp";
  consented: boolean;
  occurredAt: string;
}>;

export function createPublicPlgEvent(input: Omit<PublicPlgEvent, "occurredAt"> & { occurredAt?: string }): PublicPlgEvent | null {
  if (!input.consented) return null;
  return { ...input, occurredAt: input.occurredAt ?? new Date().toISOString() };
}

/** Aggregate-only measures; attaching a durable sink remains release-gated. */
export type GovernedRequestMeasurement = Readonly<{
  activatedProviders: number; qualifiedRequests: number; fulfilledRequests: number;
  retainedSeekers: number; successfulActions: number; totalLatencyMs: number; totalCostMinor: number;
}>;
export function governedRequestMetrics(value: GovernedRequestMeasurement) {
  const success = value.successfulActions;
  return { activation: value.activatedProviders, qualifiedRequests: value.qualifiedRequests, fulfilment: value.fulfilledRequests, retention: value.retainedSeekers, averageLatencyMs: success ? value.totalLatencyMs / success : null, costPerSuccessfulActionMinor: success ? value.totalCostMinor / success : null } as const;
}

/** Inert, consent-gated PLG vocabulary. A release owner must attach any sink. */
export const UNIVERSAL_FUNNEL_EVENT_TAXONOMY = [
  'seeker_entry', 'seeker_first_value', 'seeker_qualified_request',
  'provider_signup', 'provider_verification_submitted', 'provider_verified',
  'provider_workspace_activated', 'provider_first_value', 'trial_started', 'subscription_eligible',
] as const;
export type UniversalFunnelEventName = (typeof UNIVERSAL_FUNNEL_EVENT_TAXONOMY)[number];
export type UniversalFunnelEvent = Readonly<{
  name: UniversalFunnelEventName; audience: 'seeker' | 'provider'; consented: boolean; occurredAt: string;
}>;
export function createUniversalFunnelEvent(input: Omit<UniversalFunnelEvent, 'occurredAt'> & { occurredAt?: string }): UniversalFunnelEvent | null {
  if (input.consented !== true || !UNIVERSAL_FUNNEL_EVENT_TAXONOMY.includes(input.name)) return null;
  if (input.audience !== "provider" && input.audience !== "seeker") return null;
  return { name: input.name, audience: input.audience, consented: true, occurredAt: input.occurredAt ?? new Date().toISOString() };
}

export type EarlyAccessEventName = (typeof EARLY_ACCESS_EVENT_TAXONOMY)[number];

/** Fields that must never be sent to analytics, even after activation. */
export const PROHIBITED_ANALYTICS_FIELDS = [
  "name", "email", "phone", "prescription", "symptom", "diagnosis",
  "medical_record", "health_question", "patient_identifier",
] as const;

export function searchCrawlerDisallow(): string | undefined {
  return OAI_SEARCH_CRAWLER_ENABLED ? undefined : "/";
}

export function canRecordEarlyAccessSuccess(persistedByApprovedBackend: boolean): boolean {
  return LIVE_ANALYTICS_ENABLED && persistedByApprovedBackend;
}
