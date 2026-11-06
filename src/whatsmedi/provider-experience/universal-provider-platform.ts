import {
  PROVIDER_ONBOARDING_CATEGORIES,
  PROVIDER_TYPE_REGISTRY,
  type ProviderType,
} from './provider-type-registry';
import { PROVIDER_WORKFLOW_PACKS } from '../carenetwork/provider-workflow-packs';

/**
 * The shared platform layers every provider category uses.  This is a
 * capability contract, not an entitlement: server-side identity, membership,
 * consent and verification still decide which operations may run.
 */
export const UNIVERSAL_PROVIDER_STACK = [
  'WhatsApp-first entry and handoff',
  'WhatsMedi-owned identity and organisation membership',
  'Verified category and credential review',
  'WhatsMedi One workspace shell',
  'Service catalogue and availability controls',
  'Consent-scoped requests and provider inbox',
  'CRM tasks, follow-up and audit history',
  'MedCareGPT governed assistance with human approval',
  'Value Ledger and usage accounting',
] as const;

/**
 * Reconciled from the historical ProviderVerse lifecycle. This is descriptive
 * guidance only: every operational transition remains gated by the existing
 * server-side identity, consent, credential, verification and activation
 * contracts.
 */
export type UniversalProviderLifecycleStage = Readonly<{
  stage: string;
  action: string;
  result: string;
}>;

export const UNIVERSAL_PROVIDER_LIFECYCLE: readonly UniversalProviderLifecycleStage[] = [
  { stage: 'Discover', action: 'Choose a provider category and review its governed service direction.', result: 'Relevant provider pathway' },
  { stage: 'Register', action: 'Create an authenticated account and organisation through secure web or an approved WhatsApp handoff.', result: 'Provider account and organisation' },
  { stage: 'Verify', action: 'Submit category-specific credentials for independent review.', result: 'Reviewable scope and activation eligibility' },
  { stage: 'Set up', action: 'Configure only approved services, locations, availability, team access and permissions.', result: 'Prepared private workspace' },
  { stage: 'Activate', action: 'Complete server-authorized readiness checks before any approved capability is enabled.', result: 'Private WhatsMedi Digital Space; publication remains separately controlled' },
  { stage: 'Receive requests', action: 'Receive only consent-scoped, traceable service enquiries through approved WhatsMedi channels.', result: 'Request with a responsible provider and visible status' },
  { stage: 'Review and confirm', action: 'An authorized provider confirms suitability, capacity, timing, preparation, price and responsibility where applicable.', result: 'Accepted service, alternative or referral' },
  { stage: 'Assign and deliver', action: 'Authorized staff perform only their approved category-specific scope with required professional review.', result: 'Documented service completion' },
  { stage: 'Close and reconcile', action: 'Capture authorized completion evidence and resolve outstanding issues; commercial reconciliation is separately enabled.', result: 'Closure evidence and a clear next state' },
  { stage: 'Follow up', action: 'Verify fulfilment and unresolved needs, then agree consent-scoped aftercare or next actions.', result: 'Continuity and authorized record updates where enabled' },
  { stage: 'Grow', action: 'Review outcomes and improve operations through consented, approved provider relationships.', result: 'Sustainable provider operations' },
] as const;

export type ProviderCapabilityState = 'AVAILABLE_IN_CONTRACT' | 'RESTRICTED_PREVIEW' | 'EARLY_ACCESS';

export type ProviderAuthorizationSnapshot = Readonly<{
  authenticated: boolean;
  actorAccountId: string | null;
  requestedAccountId: string | null;
  providerType: ProviderType | null;
  verificationStatus: 'verified' | 'pending' | 'rejected';
  credentialsComplete: boolean;
  organisationVerified: boolean;
  paused: boolean;
}>;

export type ProviderAuthorizationDecision =
  | Readonly<{ permitted: true; profile: UniversalProviderProfile }>
  | Readonly<{
      permitted: false;
      profile: UniversalProviderProfile | null;
      reason:
        | 'unauthenticated'
        | 'unknown_category'
        | 'cross_account'
        | 'restricted_preview'
        | 'category_mismatch'
        | 'provider_ineligible';
    }>;

type CategoryScope = Readonly<{
  regulatedScope: string;
  approvedRoles: readonly string[];
  availableCapabilities: readonly string[];
  plannedCapabilities: readonly string[];
  aiPolicy: string;
  trustBoundaries: readonly string[];
  auditEvents: readonly string[];
  integrations: readonly string[];
}>;

export type UniversalProviderProfile = Readonly<{
  slug: string;
  label: string;
  providerType: ProviderType | null;
  state: ProviderCapabilityState;
  structure: readonly string[];
  lifecycle: readonly UniversalProviderLifecycleStage[];
  process: readonly string[];
  outcomes: readonly string[];
  evidence: readonly string[];
  conversion: readonly string[];
  continuity: readonly string[];
  requiredCredentials: readonly string[];
  workflowIds: readonly string[];
  regulatedScope: string;
  approvedRoles: readonly string[];
  availableCapabilities: readonly string[];
  plannedCapabilities: readonly string[];
  aiPolicy: string;
  trustBoundaries: readonly string[];
  auditEvents: readonly string[];
  integrations: readonly string[];
}>;

const CATEGORY_SCOPE: Readonly<Record<string, CategoryScope>> = {
  hospitals: { regulatedScope: 'Facility and department coordination; no admission or bed availability claim.', approvedRoles: ['hospital_coordinator', 'authorised_clinician'], availableCapabilities: ['Department enquiry intake', 'Referral coordination'], plannedCapabilities: ['Admission coordination', 'Discharge follow-up', 'Payer coordination'], aiPolicy: 'Administrative preparation only; clinical and admission decisions remain with the hospital.', trustBoundaries: ['Verified organisation membership', 'Purpose-specific consent', 'No emergency dispatch'], auditEvents: ['department_enquiry', 'referral_review'], integrations: ['Secure web handoff'] },
  doctors: { regulatedScope: 'Professional consultation and referral coordination within verified scope.', approvedRoles: ['registered_doctor', 'practice_staff'], availableCapabilities: ['Practice profile', 'Consultation enquiry'], plannedCapabilities: ['Appointment requests', 'Professional documentation', 'Referral follow-up'], aiPolicy: 'Drafting and routing assistance only; the doctor reviews every consequential output.', trustBoundaries: ['Professional registration', 'Organisation membership', 'Patient consent'], auditEvents: ['provider_verified', 'consultation_request'], integrations: ['Secure web handoff'] },
  clinics: { regulatedScope: 'Clinic organisation and multi-team coordination; no live scheduling claim.', approvedRoles: ['clinic_owner', 'clinic_coordinator', 'authorised_clinician'], availableCapabilities: ['Team-aware enquiry intake', 'CRM routing'], plannedCapabilities: ['Roster', 'Scheduling', 'Recalls'], aiPolicy: 'Reception and routing support only; no autonomous scheduling or clinical decision.', trustBoundaries: ['Tenant-scoped staff membership', 'Purpose-specific consent'], auditEvents: ['clinic_registered', 'team_assignment'], integrations: ['CRM'] },
  optical: { regulatedScope: 'Optical service enquiries and eyewear coordination; qualified practitioners retain clinical scope.', approvedRoles: ['optical_owner', 'optometrist', 'optical_staff'], availableCapabilities: ['Category discovery', 'Early Access onboarding'], plannedCapabilities: ['Eye-test request', 'Eyewear enquiry', 'Customer follow-up'], aiPolicy: 'Administrative support only; no diagnosis or prescription.', trustBoundaries: ['Restricted preview until verification', 'No clinical record access by retail staff'], auditEvents: ['optical_interest_registered', 'optical_review_pending'], integrations: ['WhatsApp handoff'] },
  dental: { regulatedScope: 'Dentist-led appointments, preparation and aftercare coordination.', approvedRoles: ['registered_dentist', 'dental_staff'], availableCapabilities: ['Practice profile', 'Dental enquiry'], plannedCapabilities: ['Appointment request', 'Aftercare', 'Recall'], aiPolicy: 'Administrative preparation only; dentist approves treatment communication.', trustBoundaries: ['Dental registration', 'Organisation membership', 'Consent'], auditEvents: ['dentist_verified', 'aftercare_requested'], integrations: ['CRM'] },
  diagnostics: { regulatedScope: 'Testing, collection and authorised result lifecycle; no result interpretation.', approvedRoles: ['laboratory_owner', 'laboratory_professional', 'authorised_collector'], availableCapabilities: ['Test discovery', 'Collection enquiry'], plannedCapabilities: ['Booking', 'Secure report access', 'Repeat-test journey', 'Imaging subcategories'], aiPolicy: 'Operational routing only; qualified staff authorise results.', trustBoundaries: ['Laboratory verification', 'Specimen custody', 'Report access consent'], auditEvents: ['test_request', 'collection_handoff', 'result_release_review'], integrations: ['Secure document flow'] },
  phlebotomists: { regulatedScope: 'Sample collection and chain-of-custody support under laboratory governance.', approvedRoles: ['phlebotomist', 'phlebopreneur_owner', 'collection_coordinator'], availableCapabilities: ['Qualification review', 'Restricted collection onboarding'], plannedCapabilities: ['Visit assignment', 'Collection evidence', 'Lab handoff', 'Status updates'], aiPolicy: 'Administrative support only; no independent medical authority or result release.', trustBoundaries: ['Verified qualification', 'Lab partnership', 'Specimen identity and custody'], auditEvents: ['collector_verified', 'collection_assigned', 'custody_handoff'], integrations: ['Laboratory adapter after approval'] },
  pharmacies: { regulatedScope: 'Pharmacist-controlled request and fulfilment coordination; commerce remains separately gated.', approvedRoles: ['pharmacy_owner', 'registered_pharmacist', 'pharmacy_staff'], availableCapabilities: ['Pharmacy identity', 'Restricted request intake'], plannedCapabilities: ['Prescription review', 'Quote', 'Payment', 'Fulfilment', 'Delivery', 'Refill'], aiPolicy: 'Administrative drafting only; pharmacist approves regulated outcomes.', trustBoundaries: ['Pharmacist registration', 'Secure prescription storage', 'No prescription commerce inside WhatsApp'], auditEvents: ['pharmacy_verified', 'pharmacist_review', 'quote_created'], integrations: ['Secure web/PWA only'] },
  homecare: { regulatedScope: 'Homecare assessment, serviceability and verified staff coordination.', approvedRoles: ['homecare_owner', 'care_coordinator', 'verified_worker'], availableCapabilities: ['Service-area enquiry', 'CRM follow-up'], plannedCapabilities: ['Staff assignment', 'Visit scheduling', 'Recurring care'], aiPolicy: 'Administrative coordination only; no care decision or worker assignment without approval.', trustBoundaries: ['Organisation membership', 'Worker verification', 'Family consent'], auditEvents: ['homecare_request', 'worker_assignment_review'], integrations: ['CRM'] },
  'ambulance-services': { regulatedScope: 'Non-emergency transport information and receiving-facility coordination only.', approvedRoles: ['transport_owner', 'transport_coordinator'], availableCapabilities: ['Transport enquiry', 'Coverage review'], plannedCapabilities: ['Vehicle verification', 'Dispatch approval', 'Trip tracking'], aiPolicy: 'Routing support only; never emergency dispatch.', trustBoundaries: ['Transport licence', 'Vehicle/crew verification', 'Emergency escalation boundary'], auditEvents: ['transport_request', 'facility_handoff'], integrations: ['Approved logistics adapter only'] },
  rehabilitation: { regulatedScope: 'Therapy assessment, practitioner-approved sessions and follow-up.', approvedRoles: ['registered_therapist', 'rehab_coordinator'], availableCapabilities: ['Programme enquiry', 'Professional review'], plannedCapabilities: ['Appointments', 'Session progress', 'Home visits', 'Recall'], aiPolicy: 'Administrative preparation only; practitioner approves plans and progress.', trustBoundaries: ['Professional registration', 'Consent', 'No autonomous treatment plan'], auditEvents: ['rehab_assessment', 'session_follow_up'], integrations: ['CRM'] },
  wellness: { regulatedScope: 'Wellness and prevention programmes without unsupported medical claims.', approvedRoles: ['wellness_owner', 'wellness_coach'], availableCapabilities: ['Programme information', 'Goal enquiry'], plannedCapabilities: ['Sessions', 'Habit engagement', 'Renewal'], aiPolicy: 'Non-clinical assistance only; medical concerns escalate to qualified care.', trustBoundaries: ['Scope declaration', 'No diagnosis or treatment claims'], auditEvents: ['wellness_interest', 'goal_follow_up'], integrations: ['CRM'] },
  'allied-healthcare': { regulatedScope: 'Verified allied-professional services and coordinated handoffs.', approvedRoles: ['registered_allied_professional', 'organisation_coordinator'], availableCapabilities: ['Service catalogue', 'Professional handoff'], plannedCapabilities: ['Booking request', 'Assignment', 'Visit documentation', 'Equipment subcategory workflows'], aiPolicy: 'Administrative coordination only; professional scope remains authoritative.', trustBoundaries: ['Professional scope', 'Organisation membership', 'Consent'], auditEvents: ['allied_service_request', 'handoff_review'], integrations: ['CRM'] },
  'specialty-care': { regulatedScope: 'Specialist enquiry, referral and aftercare coordination under provider review.', approvedRoles: ['specialist', 'specialty_coordinator'], availableCapabilities: ['Specialty discovery', 'Enquiry intake'], plannedCapabilities: ['Appointment/procedure coordination', 'Preparation', 'Referral', 'Aftercare'], aiPolicy: 'Preparation and routing only; specialist retains clinical decisions.', trustBoundaries: ['Specialty verification', 'Referral consent', 'No autonomous treatment'], auditEvents: ['specialty_enquiry', 'referral_review', 'aftercare_follow_up'], integrations: ['Secure web handoff'] },
};

const profileFor = (category: typeof PROVIDER_ONBOARDING_CATEGORIES[number]): UniversalProviderProfile => {
  const providerType = category.providerType;
  const pack = providerType ? PROVIDER_WORKFLOW_PACKS[providerType] : null;
  const registry = providerType ? PROVIDER_TYPE_REGISTRY[providerType] : null;
  const supported = Boolean(pack && registry);
  const scope = CATEGORY_SCOPE[category.slug];
  if (!scope) throw new Error(`Missing provider scope contract: ${category.slug}`);

  return {
    slug: category.slug,
    label: category.label,
    providerType,
    state: supported ? 'AVAILABLE_IN_CONTRACT' : 'RESTRICTED_PREVIEW',
    structure: [...UNIVERSAL_PROVIDER_STACK],
    lifecycle: UNIVERSAL_PROVIDER_LIFECYCLE,
    process: supported
      ? ['Discover', 'Register', 'Verify identity and organisation', 'Configure services', 'Receive request', 'Review and decide']
      : ['Discover', 'Register interest', 'Complete independent review', 'Use restricted preview until activation is approved'],
    outcomes: supported
      ? ['Accountable provider response', 'Explicit accepted or declined state', 'Consent-scoped follow-up']
      : ['Recorded Early Access interest', 'No privileged provider operations', 'Clear next-step status'],
    evidence: supported
      ? ['Verified membership and credentials', 'Consent and authorization decision', 'Auditable request and outcome state']
      : ['Registration and review status only', 'No claim of operational activation'],
    conversion: ['Join as a Provider', 'Start on WhatsApp', 'Continue on secure web'],
    continuity: ['CRM follow-up', 'Audit history', 'Re-entry with the same authorized identity'],
    requiredCredentials: registry?.credentials ?? [],
    workflowIds: pack?.services.map((service) => service.id) ?? [],
    ...scope,
  };
};

/** One canonical ordered profile list for all fourteen public categories. */
export const UNIVERSAL_PROVIDER_PROFILES: readonly UniversalProviderProfile[] =
  PROVIDER_ONBOARDING_CATEGORIES.map(profileFor);

export function universalProviderProfile(slug: string) {
  return UNIVERSAL_PROVIDER_PROFILES.find((profile) => profile.slug === slug) ?? null;
}

/**
 * Server-side category gate. Public category slugs are discovery inputs only;
 * this decision requires the authenticated account, verified provider type,
 * organisation checks and an account match before any workspace capability is
 * considered. Restricted categories remain preview-only.
 */
export function authorizeProviderCategory(
  requestedSlug: string,
  snapshot: ProviderAuthorizationSnapshot,
): ProviderAuthorizationDecision {
  const profile = universalProviderProfile(requestedSlug);
  if (!profile) return { permitted: false, profile: null, reason: 'unknown_category' };
  if (!snapshot.authenticated || !snapshot.actorAccountId) {
    return { permitted: false, profile, reason: 'unauthenticated' };
  }
  if (!snapshot.requestedAccountId || snapshot.actorAccountId !== snapshot.requestedAccountId) {
    return { permitted: false, profile, reason: 'cross_account' };
  }
  if (profile.state !== 'AVAILABLE_IN_CONTRACT') {
    return { permitted: false, profile, reason: 'restricted_preview' };
  }
  if (!profile.providerType || snapshot.providerType !== profile.providerType) {
    return { permitted: false, profile, reason: 'category_mismatch' };
  }
  if (
    snapshot.verificationStatus !== 'verified' ||
    !snapshot.credentialsComplete ||
    !snapshot.organisationVerified ||
    snapshot.paused
  ) {
    return { permitted: false, profile, reason: 'provider_ineligible' };
  }
  return { permitted: true, profile };
}
