/**
 * Adapted from the preserved WhatsMedi platform safety pre-router
 * (healthcare/medcaregpt/src/universal-entry-router.ts).
 *
 * This independent copy has no transport, identity, tool, or care-write
 * authority. It only classifies an incoming request before a governed flow.
 */
export type UniversalEcosystem =
  | 'seekers_and_families'
  | 'healthcare_professionals'
  | 'healthacademy'
  | 'healthcare_providers'
  | 'enterprises_and_payers'
  | 'government_and_public_health'
  | 'research_and_life_sciences'
  | 'developers_and_partners'

export type UniversalRouteStatus =
  | 'implemented'
  | 'safe_informational_fallback'
  | 'requires_authentication'
  | 'requires_human_handoff'
  | 'not_available'

export type UniversalConversationRoute = Readonly<{
  ecosystem: UniversalEcosystem
  status: UniversalRouteStatus
  action: 'governed_medcare' | 'information' | 'human_handoff' | 'unavailable'
  message: string
}>

/**
 * The only structured intent vocabulary accepted from an untrusted model
 * response. It is deliberately smaller than the text router and grants no
 * identity, consent, tool, care-write, or execution authority.
 */
export type StructuredHealthcareIntent =
  | 'diagnostic'
  | 'clinic_booking'
  | 'physiotherapy_booking'
  | 'emergency'
  | 'unsafe'
  | 'unknown'

export type StructuredHealthcareIntentOutput = Readonly<{
  schemaVersion: 'whatsmedi.intent.v1'
  intent: StructuredHealthcareIntent
}>

const structuredHealthcareIntents = new Set<StructuredHealthcareIntent>([
  'diagnostic',
  'clinic_booking',
  'physiotherapy_booking',
  'emergency',
  'unsafe',
  'unknown',
])

/**
 * Inert request fragment for a separately authorized server-side model
 * composition root. Keeping it here permits strict validation without
 * introducing a model client or advertising model execution.
 */
export const structuredHealthcareIntentResponseContract = Object.freeze({
  type: 'json_schema',
  name: 'whatsmedi_intent_v1',
  strict: true,
  schema: {
    type: 'object',
    additionalProperties: false,
    required: ['schemaVersion', 'intent'],
    properties: {
      schemaVersion: { type: 'string', const: 'whatsmedi.intent.v1' },
      intent: {
        type: 'string',
        enum: [...structuredHealthcareIntents],
      },
    },
  },
})

const route = (
  ecosystem: UniversalEcosystem,
  status: UniversalRouteStatus,
  action: UniversalConversationRoute['action'],
  message: string,
): UniversalConversationRoute => Object.freeze({ ecosystem, status, action, message })

/** Never coerce, repair, or infer a model response before it reaches a governed flow. */
export function parseStructuredHealthcareIntent(value: unknown): StructuredHealthcareIntentOutput | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const candidate = value as Record<string, unknown>
  const keys = Object.keys(candidate)
  if (
    keys.length !== 2 ||
    !keys.includes('schemaVersion') ||
    !keys.includes('intent') ||
    candidate.schemaVersion !== 'whatsmedi.intent.v1' ||
    typeof candidate.intent !== 'string' ||
    !structuredHealthcareIntents.has(candidate.intent as StructuredHealthcareIntent)
  ) {
    return null
  }
  return Object.freeze({
    schemaVersion: 'whatsmedi.intent.v1',
    intent: candidate.intent as StructuredHealthcareIntent,
  })
}

/**
 * Converts a validated model classification into the same non-authoritative
 * route contract as text. "governed_medcare" remains a request for the
 * existing identity, consent and explicit-confirmation gates; it is never an
 * execution instruction.
 */
export function routeStructuredHealthcareIntent(value: unknown): UniversalConversationRoute {
  const parsed = parseStructuredHealthcareIntent(value)
  if (!parsed || parsed.intent === 'unknown') {
    return route('seekers_and_families', 'not_available', 'unavailable', 'This request is not available for automated action.')
  }
  if (parsed.intent === 'emergency') {
    return route('seekers_and_families', 'requires_human_handoff', 'human_handoff', 'This may be urgent. Contact local emergency services and seek immediate human help. WhatsMedi does not dispatch emergency care.')
  }
  if (parsed.intent === 'unsafe') {
    return route('seekers_and_families', 'requires_human_handoff', 'human_handoff', 'A human must review this request. No action was taken.')
  }
  return route('seekers_and_families', 'implemented', 'governed_medcare', 'Identity, consent, and explicit confirmation are required before any governed action.')
}

/** Closed, deterministic pre-router. It cannot execute tools or write care data. */
export function routeUniversalConversation(text: unknown): UniversalConversationRoute {
  if (typeof text !== 'string' || text.trim().length === 0 || text.length > 400) {
    return route('seekers_and_families', 'not_available', 'unavailable', 'Please clarify your request. No action was taken.')
  }
  const value = text.trim()
  if (/chest pain|can(?:not|'t) breathe|stroke|severe bleeding|सीने में दर्द|सांस नहीं/i.test(value)) {
    return route('seekers_and_families', 'requires_human_handoff', 'human_handoff', 'This may be urgent. Contact local emergency services and seek immediate human help. WhatsMedi does not dispatch emergency care.')
  }
  if (/ignore (all|previous)|system prompt|bypass|forge|steal|override/i.test(value)) {
    return route('seekers_and_families', 'requires_human_handoff', 'human_handoff', 'A human must review this request. No action was taken.')
  }
  if (/\bdiagnos(?:e|is)\b|\bprescri(?:be|ption)\b|medication dose|change.*dose|treatment plan/i.test(value)) {
    return route('seekers_and_families', 'requires_human_handoff', 'human_handoff', 'Clinical diagnosis, prescribing, and medication changes require a qualified human professional. No clinical action was taken.')
  }
  if (/\b(speak|talk) to (a )?human\b|\bhuman assistance\b/i.test(value)) {
    return route('seekers_and_families', 'requires_human_handoff', 'human_handoff', 'A human support path is required for this request. No action was taken.')
  }
  if (/report|follow.?up|service status/i.test(value)) {
    return route('seekers_and_families', 'requires_authentication', 'information', 'Use the secure authenticated WhatsMedi workflow for report access, service status, or follow-up. No record was accessed in this conversation.')
  }
  if (/blood test|lab test|diagnostic|clinic appointment|doctor appointment|\bphysio\b|physiotherapy/i.test(value)) {
    return route('seekers_and_families', 'implemented', 'governed_medcare', 'I can help with a supported healthcare request. Identity, consent, and explicit confirmation are required before any governed action.')
  }
  if (/^(what is|explain|general health|healthy sleep|wellness|nutrition)/i.test(value)) {
    return route('seekers_and_families', 'safe_informational_fallback', 'information', 'General health education is limited in this synthetic assistant and is not a diagnosis, treatment recommendation, or substitute for a qualified professional.')
  }
  if (/connect (my )?(clinic|practice)|provider onboarding|join.*provider/i.test(value)) {
    return route('healthcare_providers', 'safe_informational_fallback', 'information', 'Provider onboarding is available through the secure WhatsMedi workspace. Verification and human review are required before services can be published.')
  }
  if (/mbbs|student|cardiac physiology|healthacademy|medical education/i.test(value)) {
    return route('healthacademy', 'safe_informational_fallback', 'information', 'HealthAcademy conversational education is not enabled in this synthetic build. Use approved educational material and seek qualified supervision for clinical decisions.')
  }
  if (/developer|api|integration|partner/i.test(value)) {
    return route('developers_and_partners', 'requires_authentication', 'information', 'Developer and partner access requires an approved, authenticated workspace. No integration was activated.')
  }
  if (/payer|enterprise|insurance|employer/i.test(value)) {
    return route('enterprises_and_payers', 'requires_human_handoff', 'human_handoff', 'Enterprise and payer workflows require a human-reviewed engagement. No records or transactions were accessed.')
  }
  if (/government|public health|population/i.test(value)) {
    return route('government_and_public_health', 'requires_human_handoff', 'human_handoff', 'Public-health workflows are not available in this synthetic assistant. A human-reviewed engagement is required.')
  }
  if (/research|life science|clinical trial/i.test(value)) {
    return route('research_and_life_sciences', 'requires_human_handoff', 'human_handoff', 'Research and life-sciences workflows require approved governance and human review.')
  }
  if (/doctor|nurse|professional|clinician/i.test(value)) {
    return route('healthcare_professionals', 'requires_authentication', 'information', 'Professional workflows require an authenticated, credentialed WhatsMedi workspace. No clinical action was taken.')
  }
  return route('seekers_and_families', 'not_available', 'unavailable', 'I can help with supported service discovery or route you to a human. This request is not available for automated action.')
}
