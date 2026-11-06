/** Public seeker copy is data, not a Next.js route export. */
export const SEEKER_SAFE_PATH = [
  'Understand a healthcare question and prepare only the relevant context.',
  'Explore a suitable professional scope, service area and actual availability when an approved service is available.',
  'Confirm the service, timing, preparation, price and responsible provider through a governed flow.',
  'Continue with verified outcomes, outstanding needs and appropriate follow-up.',
] as const

export const SEEKER_CONSENT_GUARDRAIL =
  'Identity, minimum relevant information and purpose-specific consent connect supported steps. Professionals retain clinical decisions and approvals.'

export const SEEKER_URGENT_CARE_NOTICE =
  'For urgent or potentially life-threatening concerns, seek emergency medical care immediately. This website is not an emergency response.'
