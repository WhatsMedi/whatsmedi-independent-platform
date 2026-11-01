import { PROVIDER_JOURNEYS, SEEKER_JOURNEYS } from './public-catalog'

export type Availability = 'AVAILABLE' | 'LIMITED_BETA' | 'EARLY_ACCESS' | 'PLANNED' | 'RESTRICTED_PREVIEW'
export type Stakeholder = 'SEEKER' | 'PROVIDER' | 'MEDIMITRA' | 'DEVELOPER'

export type StructureProcessOutcome = Readonly<{
  entityId: string
  route: string
  stakeholder: Stakeholder
  structure: string
  capability: string
  problem: string
  trigger: string
  preconditions: readonly string[]
  owner: string
  process: readonly string[]
  status: string
  outcome: string
  evidence: string
  nextAction: Readonly<{ label: string; href: string }>
  availability: Availability
  continuity: string
}>

export const PROVIDER_SPO_CONTRACT: StructureProcessOutcome = {
  entityId: 'provider-acquisition-and-activation',
  route: '/providers',
  stakeholder: 'PROVIDER',
  structure: 'Provider category discovery, WhatsMedi One workspace direction and governed onboarding.',
  capability: 'Help a provider understand fit, enter the correct category and request verified access.',
  problem: 'Provider teams need a clear path from interest to accountable digital operations.',
  trigger: 'Select a provider category or choose provider onboarding.',
  preconditions: ['Valid provider category selection', 'Identity and organisation evidence when required', 'Server-authorized verification before privileged access'],
  owner: 'Provider organisation and WhatsMedi verification team',
  process: ['Choose category', 'Register or authenticate', 'Submit verification evidence', 'Receive a server-authorized status', 'Use only the workspace capabilities granted to the tenant'],
  status: 'EARLY_ACCESS',
  outcome: 'A truthful onboarding status and an appropriate next step; no category selection alone grants provider authority.',
  evidence: 'Registration record, verification status and audited membership decision when the development backend is configured.',
  nextAction: { label: 'Start provider onboarding', href: '/signup?role=provider' },
  availability: 'EARLY_ACCESS',
  continuity: 'Return to the same role-aware onboarding or verified provider workspace after status changes.',
}

export const SEEKER_SPO_CONTRACTS: readonly StructureProcessOutcome[] = SEEKER_JOURNEYS.map(([slug, title, summary]) => ({
  entityId: `seeker-${slug}`,
  route: `/seekers/${slug}`,
  stakeholder: 'SEEKER',
  structure: title,
  capability: summary,
  problem: 'A person needs a clear, safe next step for a health question or care-navigation need.',
  trigger: `Open the ${title} journey`,
  preconditions: ['User-controlled input', 'Consent when a supported workflow requires it', 'Authenticated access for private records or actions'],
  owner: 'Seeker, with qualified professionals or verified providers where applicable',
  process: ['Describe the need', 'Review the available information or options', 'Provide consent for any supported handoff', 'Continue through the authorized pathway'],
  status: 'PLANNED',
  outcome: 'A clearer next step or an accurate unavailable state; no diagnosis, booking or completed care is implied.',
  evidence: 'User-visible status, authorized route response and persisted record only when the backend contract supports it.',
  nextAction: { label: 'Open journey', href: `/seekers/${slug}` },
  availability: slug === 'ask-health-question' ? 'LIMITED_BETA' : 'PLANNED',
  continuity: 'Return to the same journey to review a supported status or continue with secure web/WhatsApp handoff.',
}))

export const PROVIDER_CATEGORY_SPO_CONTRACTS: readonly StructureProcessOutcome[] = PROVIDER_JOURNEYS.map(([slug, label, href]) => ({
  ...PROVIDER_SPO_CONTRACT,
  entityId: `provider-category-${slug}`,
  route: href,
  structure: label,
  capability: `Review the ${label} pathway and its category-specific eligibility and workflow boundaries.`,
  trigger: `Open the ${label} category page`,
  nextAction: { label: `Review ${label}`, href },
  availability: 'EARLY_ACCESS',
}))
