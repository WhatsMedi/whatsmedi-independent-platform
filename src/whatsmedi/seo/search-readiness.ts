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
