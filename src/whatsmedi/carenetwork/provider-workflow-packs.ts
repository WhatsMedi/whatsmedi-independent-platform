import {
  PROVIDER_TYPE_REGISTRY,
  PROVIDER_TYPES,
  isProviderType,
  type ProviderType,
} from '../provider-experience/provider-type-registry';
import {
  isAccountAuthorization,
} from '../operations/account-authorization';
import {
  isProviderEligible,
  type ProviderEligibility,
} from './service-request-contract';
import { REFERRAL_ROUTE_POLICY } from './provider-referral-journey';

export type WorkflowRequester = 'SEEKER' | 'PROVIDER';
export type WorkflowAction =
  | 'SEEKER_REQUEST'
  | 'PROVIDER_REQUEST_ACK'
  | 'PROVIDER_REQUEST_DECISION'
  | 'PROVIDER_REFERRAL'
  | 'PROVIDER_REFERRAL_ACK'
  | 'PROVIDER_REFERRAL_DECISION'
  | 'EPISODE_BEGIN'
  | 'EPISODE_FOLLOW_UP'
  | 'STATUS_READ';
export type WorkflowContract = 'J0' | 'J1' | 'J2' | 'J3';
export type WorkflowService = Readonly<{
  id: string;
  function: string;
  consentPurpose: 'care_coordination' | 'appointment_booking';
  requiresProfessionalApproval: boolean;
  requiresLegalGate: boolean;
  requiresEnhancedAccess: boolean;
  outcomeEvidence: string;
  followUp: string;
}>;
export type ProviderWorkflowPack = Readonly<{
  category: ProviderType;
  function: string;
  requesterRoles: readonly WorkflowRequester[];
  responsibleRole: string;
  requiredCredentials: readonly string[];
  professionalApproval: string;
  externalAdapter: string;
  services: readonly WorkflowService[];
  forward: readonly string[];
  reverse: readonly string[];
  cancellation: string;
  escalation: string;
  contracts: readonly WorkflowContract[];
}>;
export type WorkflowResolution =
  | Readonly<{
      permitted: true;
      pack: ProviderWorkflowPack;
      service: WorkflowService;
      contracts: readonly WorkflowContract[];
      returnStates: readonly ['ACKNOWLEDGED', 'ACCEPTED', 'DECLINED', 'CANCELLED'];
      outcome: { requiresProfessionalVerification: true; evidence: string; followUp: string };
    }>
  | Readonly<{ permitted: false; reason: WorkflowDenialReason }>;
export type WorkflowDenialReason =
  | 'unauthenticated'
  | 'unknown_category'
  | 'unknown_service'
  | 'wrong_requester'
  | 'cross_tenant'
  | 'provider_ineligible'
  | 'consent_required'
  | 'professional_approval_required'
  | 'legal_gate_required'
  | 'enhanced_access_required'
  | 'provider_pair_denied';

type PackInput = Omit<ProviderWorkflowPack, 'requiredCredentials'>;
const service = (
  id: string,
  functionName: string,
  consentPurpose: WorkflowService['consentPurpose'],
  outcomeEvidence: string,
  followUp: string,
  gates: Partial<Pick<WorkflowService, 'requiresProfessionalApproval' | 'requiresLegalGate' | 'requiresEnhancedAccess'>> = {}
): WorkflowService => ({
  id,
  function: functionName,
  consentPurpose,
  outcomeEvidence,
  followUp,
  requiresProfessionalApproval: gates.requiresProfessionalApproval ?? true,
  requiresLegalGate: gates.requiresLegalGate ?? false,
  requiresEnhancedAccess: gates.requiresEnhancedAccess ?? false,
});
const standard = (
  category: ProviderType,
  input: Omit<PackInput, 'category'>
): ProviderWorkflowPack => ({
  category,
  requiredCredentials: PROVIDER_TYPE_REGISTRY[category].credentials,
  ...input,
});

/**
 * Declarative J4 policy layer. It has no database, clinical, messaging,
 * commerce, or fulfilment side effect. J0–J3 remain the execution contracts.
 */
export const PROVIDER_WORKFLOW_PACKS: Readonly<Record<ProviderType, ProviderWorkflowPack>> = {
  DOCTOR: standard('DOCTOR', {
    function: 'Consultation, professional review, and permitted referral coordination.',
    requesterRoles: ['SEEKER', 'PROVIDER'], responsibleRole: 'Registered doctor',
    professionalApproval: 'Registered doctor must accept and verify the operational outcome.',
    externalAdapter: 'No clinical-system adapter is activated by this pack.',
    services: [service('consultation', 'Consultation request', 'appointment_booking', 'Professional consultation completion evidence', 'Authorised follow-up preparation'), service('professional_referral_review', 'Professional referral review', 'care_coordination', 'Doctor review evidence and permitted referral decision', 'Referring provider response')],
    forward: ['intake', 'consent', 'J1 request', 'doctor acknowledgement', 'doctor accept or decline'],
    reverse: ['acknowledgement', 'accept or decline', 'authorised follow-up'], cancellation: 'Seeker may cancel pending request.', escalation: 'Escalate to human clinical governance where required.', contracts: ['J0', 'J1', 'J2', 'J3'],
  }),
  CLINIC: standard('CLINIC', {
    function: 'Multi-professional appointments and coordinated clinic services.',
    requesterRoles: ['SEEKER', 'PROVIDER'], responsibleRole: 'Authorised clinic professional',
    professionalApproval: 'An authorised clinic professional must confirm the service outcome.',
    externalAdapter: 'No scheduling or clinical adapter is activated by this pack.',
    services: [service('multi_professional_appointment', 'Multi-professional appointment', 'appointment_booking', 'Authorised attendance or service completion evidence', 'Clinic follow-up'), service('coordinated_clinic_service', 'Coordinated clinic service', 'care_coordination', 'Professional service-stage evidence', 'Authorised provider response')],
    forward: ['intake', 'consent', 'J1 request', 'clinic acknowledgement', 'accept or decline'], reverse: ['acknowledgement', 'accept or decline', 'follow-up'], cancellation: 'Seeker may cancel pending request.', escalation: 'Escalate to clinic governance.', contracts: ['J0', 'J1', 'J2', 'J3'],
  }),
  HOSPITAL: standard('HOSPITAL', {
    function: 'Facility service enquiries, admissions coordination, and discharge coordination.',
    requesterRoles: ['SEEKER', 'PROVIDER'], responsibleRole: 'Authorised hospital coordinator',
    professionalApproval: 'Hospital-authorised professional verification is required.',
    externalAdapter: 'Receiving-facility and discharge systems require separate approved adapters.',
    services: [service('admission_enquiry', 'Facility admission enquiry', 'care_coordination', 'Authorised facility response', 'Receiving-facility coordination'), service('discharge_coordination', 'Discharge coordination', 'care_coordination', 'Authorised discharge coordination evidence', 'Follow-up handoff')],
    forward: ['intake', 'consent', 'J1 request', 'hospital acknowledgement', 'accept or decline'], reverse: ['acknowledgement', 'accept or decline', 'facility follow-up'], cancellation: 'Seeker may cancel pending request.', escalation: 'Escalate to authorised hospital operations.', contracts: ['J0', 'J1', 'J2', 'J3'],
  }),
  PHARMACY: standard('PHARMACY', {
    function: 'Restricted request coordination only; no medicine sale, dispensing, or payment activation.',
    requesterRoles: ['SEEKER', 'PROVIDER'], responsibleRole: 'Registered pharmacist',
    professionalApproval: 'Registered pharmacist and applicable legal controls must approve any operational outcome.',
    externalAdapter: 'Regulated commerce and prescription adapters are intentionally inactive.',
    services: [service('restricted_request_coordination', 'Restricted pharmacy request coordination', 'care_coordination', 'Pharmacist and legal-gate evidence', 'Authorised requester update', { requiresLegalGate: true })],
    forward: ['intake', 'consent', 'J1 request', 'pharmacist acknowledgement', 'accept or decline'], reverse: ['acknowledgement', 'accept or decline', 'non-commerce follow-up'], cancellation: 'Seeker may cancel pending request.', escalation: 'Escalate to pharmacist and legal governance.', contracts: ['J0', 'J1', 'J2'],
  }),
  DIAGNOSTIC_LAB: standard('DIAGNOSTIC_LAB', {
    function: 'Testing requests, collection coordination, and approved result lifecycle.',
    requesterRoles: ['SEEKER', 'PROVIDER'], responsibleRole: 'Qualified laboratory professional',
    professionalApproval: 'Qualified laboratory professional verification is required.',
    externalAdapter: 'Result delivery requires a separate approved clinical adapter.',
    services: [service('testing_request', 'Diagnostic testing request', 'care_coordination', 'Qualified laboratory completion evidence', 'Authorised result-lifecycle follow-up'), service('collection_coordination', 'Collection coordination', 'appointment_booking', 'Collection attendance evidence', 'Laboratory follow-up'), service('approved_result_lifecycle', 'Approved result lifecycle', 'care_coordination', 'Qualified result approval evidence', 'Authorised provider return')],
    forward: ['intake', 'consent', 'J1 request', 'laboratory acknowledgement', 'accept or decline'], reverse: ['acknowledgement', 'accept or decline', 'approved follow-up'], cancellation: 'Seeker may cancel pending request.', escalation: 'Escalate to laboratory governance.', contracts: ['J0', 'J1', 'J2', 'J3'],
  }),
  IMAGING_CENTRE: standard('IMAGING_CENTRE', {
    function: 'Imaging bookings and qualified reporting coordination.',
    requesterRoles: ['SEEKER', 'PROVIDER'], responsibleRole: 'Qualified imaging professional',
    professionalApproval: 'Qualified imaging reporting approval is required.',
    externalAdapter: 'Imaging archive/report adapters require separate approval.',
    services: [service('imaging_booking', 'Imaging booking', 'appointment_booking', 'Authorised booking or attendance evidence', 'Imaging follow-up'), service('qualified_reporting', 'Qualified imaging reporting coordination', 'care_coordination', 'Qualified reporting evidence', 'Authorised provider return')],
    forward: ['intake', 'consent', 'J1 request', 'imaging acknowledgement', 'accept or decline'], reverse: ['acknowledgement', 'accept or decline', 'authorised follow-up'], cancellation: 'Seeker may cancel pending request.', escalation: 'Escalate to imaging governance.', contracts: ['J0', 'J1', 'J2', 'J3'],
  }),
  OPTICAL_PRACTICE: standard('OPTICAL_PRACTICE', {
    function: 'Optical examination, eyewear, and service coordination; never autonomous diagnosis or prescription modification.',
    requesterRoles: ['SEEKER', 'PROVIDER'], responsibleRole: 'Verified optical practice professional',
    professionalApproval: 'A verified optical practice must review the request and any completion evidence.',
    externalAdapter: 'No prescription, retail checkout, fulfilment, or clinical record adapter is activated by this pack.',
    services: [service('optical_exam_coordination', 'Optical examination coordination', 'appointment_booking', 'Verified practice attendance or response evidence', 'Optical follow-up'), service('eyewear_service_coordination', 'Eyewear service coordination', 'appointment_booking', 'Verified optical service evidence', 'Optical follow-up')],
    forward: ['intake', 'consent', 'J1 request', 'verified optical acknowledgement', 'accept or decline'], reverse: ['acknowledgement', 'accept or decline', 'authorised follow-up'], cancellation: 'Seeker may cancel pending request.', escalation: 'Escalate red-flag eye symptoms and clinical decisions to qualified human care.', contracts: ['J0', 'J1', 'J2'],
  }),
  OPTOMETRIST: standard('OPTOMETRIST', {
    function: 'Optometry consultation coordination under verified professional judgement.',
    requesterRoles: ['SEEKER', 'PROVIDER'], responsibleRole: 'Verified optometrist',
    professionalApproval: 'A verified optometrist must review every service response and completion assertion.',
    externalAdapter: 'No autonomous diagnosis, prescription modification, or clinical record adapter is activated by this pack.',
    services: [service('optometry_consultation', 'Optometry consultation coordination', 'appointment_booking', 'Verified professional response or attendance evidence', 'Optometry follow-up')],
    forward: ['intake', 'consent', 'J1 request', 'verified optometrist acknowledgement', 'accept or decline'], reverse: ['acknowledgement', 'accept or decline', 'authorised follow-up'], cancellation: 'Seeker may cancel pending request.', escalation: 'Escalate urgent eye concerns to qualified human care.', contracts: ['J0', 'J1', 'J2'],
  }),
  DENTIST: standard('DENTIST', {
    function: 'Dental appointments, care stages, and aftercare coordination.',
    requesterRoles: ['SEEKER'], responsibleRole: 'Registered dentist',
    professionalApproval: 'Registered dentist verification is required.',
    externalAdapter: 'No dental clinical adapter is activated by this pack.',
    services: [service('dental_appointment', 'Dental appointment', 'appointment_booking', 'Professional attendance evidence', 'Aftercare follow-up'), service('aftercare_coordination', 'Dental aftercare coordination', 'care_coordination', 'Professional care-stage evidence', 'Authorised follow-up')],
    forward: ['intake', 'consent', 'J1 request', 'dentist acknowledgement', 'accept or decline'], reverse: ['acknowledgement', 'accept or decline', 'aftercare follow-up'], cancellation: 'Seeker may cancel pending request.', escalation: 'Escalate to dental professional review.', contracts: ['J0', 'J1'],
  }),
  PHYSIOTHERAPIST: standard('PHYSIOTHERAPIST', {
    function: 'Rehabilitation sessions and authorised follow-up coordination.',
    requesterRoles: ['SEEKER', 'PROVIDER'], responsibleRole: 'Registered physiotherapist',
    professionalApproval: 'Registered physiotherapist verification is required.',
    externalAdapter: 'No rehabilitation record adapter is activated by this pack.',
    services: [service('rehabilitation_session', 'Rehabilitation session', 'appointment_booking', 'Professional session evidence', 'Rehabilitation follow-up'), service('rehabilitation_follow_up', 'Rehabilitation follow-up', 'care_coordination', 'Professional follow-up evidence', 'Authorised referral return')],
    forward: ['intake', 'consent', 'J1 request', 'physiotherapist acknowledgement', 'accept or decline'], reverse: ['acknowledgement', 'accept or decline', 'follow-up'], cancellation: 'Seeker may cancel pending request.', escalation: 'Escalate to professional review.', contracts: ['J0', 'J1', 'J2'],
  }),
  HOMECARE_AGENCY: standard('HOMECARE_AGENCY', {
    function: 'Qualified worker assignment and visit-evidence coordination.',
    requesterRoles: ['SEEKER', 'PROVIDER'], responsibleRole: 'Authorised homecare coordinator',
    professionalApproval: 'Authorised worker assignment and visit evidence are required.',
    externalAdapter: 'Worker dispatch and visit records require separate approved adapters.',
    services: [service('qualified_worker_assignment', 'Qualified worker assignment', 'care_coordination', 'Authorised assignment evidence', 'Visit coordination follow-up'), service('visit_evidence_coordination', 'Visit evidence coordination', 'care_coordination', 'Authorised visit evidence', 'Provider return')],
    forward: ['intake', 'consent', 'J1 request', 'homecare acknowledgement', 'accept or decline'], reverse: ['acknowledgement', 'accept or decline', 'visit follow-up'], cancellation: 'Seeker may cancel pending request.', escalation: 'Escalate to homecare governance.', contracts: ['J0', 'J1', 'J2'],
  }),
  NURSING_PROVIDER: standard('NURSING_PROVIDER', {
    function: 'Professional-scope nursing services and follow-up coordination.',
    requesterRoles: ['SEEKER', 'PROVIDER'], responsibleRole: 'Registered nurse or authorised nursing professional',
    professionalApproval: 'Professional-scope verification is required.',
    externalAdapter: 'Nursing records and dispatch require separate approved adapters.',
    services: [service('authorised_nursing_service', 'Authorised nursing service', 'care_coordination', 'Professional nursing evidence', 'Nursing follow-up')],
    forward: ['intake', 'consent', 'J1 request', 'nursing acknowledgement', 'accept or decline'], reverse: ['acknowledgement', 'accept or decline', 'follow-up'], cancellation: 'Seeker may cancel pending request.', escalation: 'Escalate to nursing governance.', contracts: ['J0', 'J1', 'J2', 'J3'],
  }),
  MENTAL_HEALTH_PROFESSIONAL: standard('MENTAL_HEALTH_PROFESSIONAL', {
    function: 'Confidential professional coordination with enhanced access and escalation.',
    requesterRoles: ['SEEKER', 'PROVIDER'], responsibleRole: 'Qualified mental-health professional',
    professionalApproval: 'Qualified professional review and enhanced confidentiality controls are required.',
    externalAdapter: 'No mental-health record or crisis-service adapter is activated by this pack.',
    services: [service('confidential_consultation', 'Confidential consultation coordination', 'appointment_booking', 'Qualified professional outcome evidence', 'Confidential authorised follow-up', { requiresEnhancedAccess: true }), service('confidential_follow_up', 'Confidential follow-up coordination', 'care_coordination', 'Qualified professional follow-up evidence', 'Escalation only through approved channels', { requiresEnhancedAccess: true })],
    forward: ['intake', 'enhanced consent', 'J1 request', 'professional acknowledgement', 'accept or decline'], reverse: ['acknowledgement', 'accept or decline', 'confidential follow-up'], cancellation: 'Seeker may cancel pending request.', escalation: 'Escalate only through approved professional pathways.', contracts: ['J0', 'J1', 'J2'],
  }),
  SPECIALTY_CARE: standard('SPECIALTY_CARE', {
    function: 'Configured specialty consultation and follow-up coordination; no generic specialty grants unrestricted healthcare authority.',
    requesterRoles: ['SEEKER', 'PROVIDER'], responsibleRole: 'Verified specialty professional',
    professionalApproval: 'A verified specialty professional must review the named specialty/service binding and outcome evidence.',
    externalAdapter: 'No specialty clinical-system, diagnosis, prescription, or procedure adapter is activated by this pack.',
    services: [service('specialty_consultation', 'Specialty consultation coordination', 'appointment_booking', 'Verified specialty response or attendance evidence', 'Specialty follow-up'), service('specialty_follow_up', 'Specialty follow-up coordination', 'appointment_booking', 'Verified specialty follow-up evidence', 'Authorised specialty return')],
    forward: ['intake', 'named specialty consent', 'J1 request', 'verified specialist acknowledgement', 'accept or decline'], reverse: ['acknowledgement', 'accept or decline', 'authorised follow-up'], cancellation: 'Seeker may cancel pending request.', escalation: 'Unknown specialty, clinical decisions, and urgent concerns require qualified human escalation.', contracts: ['J0', 'J1', 'J2'],
  }),
  AMBULANCE_SERVICE: standard('AMBULANCE_SERVICE', {
    function: 'Authorised transport requests and receiving-facility handoff coordination; never emergency dispatch.',
    requesterRoles: ['SEEKER', 'PROVIDER'], responsibleRole: 'Authorised transport coordinator',
    professionalApproval: 'Authorised transport and receiving-facility verification are required.',
    externalAdapter: 'Emergency dispatch and live transport systems are intentionally inactive.',
    services: [service('authorised_transport_request', 'Authorised transport request', 'care_coordination', 'Authorised transport coordination evidence', 'Receiving-facility handoff', { requiresLegalGate: true })],
    forward: ['intake', 'consent', 'J1 request', 'transport acknowledgement', 'accept or decline'], reverse: ['acknowledgement', 'accept or decline', 'receiving-facility handoff'], cancellation: 'Seeker may cancel pending request.', escalation: 'Direct emergency situations to authorised emergency channels.', contracts: ['J0', 'J1', 'J2'],
  }),
  HOMECARE: standard('HOMECARE', {
    function: 'Homecare coordination and authorised visit requests.',
    requesterRoles: ['SEEKER', 'PROVIDER'], responsibleRole: 'Authorised homecare coordinator',
    professionalApproval: 'Organisation verification and scope checks are required before any service outcome.',
    externalAdapter: 'No homecare dispatch or staffing adapter is activated by this pack.',
    services: [service('homecare_request', 'Homecare request', 'care_coordination', 'Authorised provider response', 'Follow-up preparation')],
    forward: ['intake', 'consent', 'J1 request', 'homecare acknowledgement', 'accept or decline'], reverse: ['acknowledgement', 'accept or decline', 'follow-up'], cancellation: 'Seeker may cancel pending request.', escalation: 'Escalate to authorised homecare operations.', contracts: ['J0', 'J1', 'J2', 'J3'],
  }),
  WELLNESS: standard('WELLNESS', {
    function: 'Wellness and prevention coordination within an approved scope.',
    requesterRoles: ['SEEKER', 'PROVIDER'], responsibleRole: 'Authorised wellness provider',
    professionalApproval: 'Provider identity and service scope must be independently reviewed.',
    externalAdapter: 'No wellness booking or outcomes adapter is activated by this pack.',
    services: [service('wellness_request', 'Wellness request', 'care_coordination', 'Authorised provider response', 'Follow-up preparation')],
    forward: ['intake', 'consent', 'J1 request', 'wellness acknowledgement', 'accept or decline'], reverse: ['acknowledgement', 'accept or decline', 'follow-up'], cancellation: 'Seeker may cancel pending request.', escalation: 'Escalate to authorised wellness operations.', contracts: ['J0', 'J1', 'J2', 'J3'],
  }),
};

export type WorkflowResolveInput = Readonly<{
  actor: unknown;
  action: WorkflowAction;
  requesterAccountId: string;
  requesterRole: WorkflowRequester;
  sourceProviderCategory?: ProviderType;
  targetAccountId: string;
  targetEligibility: ProviderEligibility;
  category: unknown;
  serviceId: string;
  consentActive: boolean;
  professionalApproval: boolean;
  legalGate: boolean;
  enhancedAccess: boolean;
}>;

/** Fail-closed policy resolver; it returns no clinical, credential, or patient data. */
export function resolveProviderWorkflow(input: WorkflowResolveInput): WorkflowResolution {
  if (!isAccountAuthorization(input.actor)) return { permitted: false, reason: 'unauthenticated' };
  if (!isProviderType(input.category)) return { permitted: false, reason: 'unknown_category' };
  const pack = PROVIDER_WORKFLOW_PACKS[input.category];
  const providerResponse = ['PROVIDER_REQUEST_ACK', 'PROVIDER_REQUEST_DECISION', 'PROVIDER_REFERRAL_ACK', 'PROVIDER_REFERRAL_DECISION'].includes(input.action);
  const actorAccount = providerResponse ? input.targetAccountId : input.requesterAccountId;
  if (input.actor.accountId !== actorAccount || input.targetAccountId === input.requesterAccountId)
    return { permitted: false, reason: 'cross_tenant' };
  if (
    (input.action === 'SEEKER_REQUEST' || input.action === 'EPISODE_BEGIN') &&
    input.requesterRole !== 'SEEKER'
  ) return { permitted: false, reason: 'wrong_requester' };
  if (
    input.action === 'PROVIDER_REFERRAL' &&
    input.requesterRole !== 'PROVIDER'
  ) return { permitted: false, reason: 'wrong_requester' };
  if (!pack.requesterRoles.includes(input.requesterRole)) return { permitted: false, reason: 'wrong_requester' };
  if (input.targetEligibility.providerCategory !== pack.category || !isProviderEligible(input.targetEligibility))
    return { permitted: false, reason: 'provider_ineligible' };
  const service = pack.services.find((candidate) => candidate.id === input.serviceId);
  if (!service) return { permitted: false, reason: 'unknown_service' };
  if (!input.consentActive) return { permitted: false, reason: 'consent_required' };
  if (service.requiresProfessionalApproval && !input.professionalApproval)
    return { permitted: false, reason: 'professional_approval_required' };
  if (service.requiresLegalGate && !input.legalGate) return { permitted: false, reason: 'legal_gate_required' };
  if (service.requiresEnhancedAccess && !input.enhancedAccess)
    return { permitted: false, reason: 'enhanced_access_required' };
  if (
    input.action === 'PROVIDER_REFERRAL' &&
    (!input.sourceProviderCategory ||
      !REFERRAL_ROUTE_POLICY.some(([from, to]) => from === input.sourceProviderCategory && to === pack.category))
  )
    return { permitted: false, reason: 'provider_pair_denied' };
  return {
    permitted: true,
    pack,
    service,
    contracts: pack.contracts,
    returnStates: ['ACKNOWLEDGED', 'ACCEPTED', 'DECLINED', 'CANCELLED'],
    outcome: { requiresProfessionalVerification: true, evidence: service.outcomeEvidence, followUp: service.followUp },
  };
}

/** Acceptance/booking is never operational completion without verified evidence. */
export function canRecordWorkflowOutcome(
  resolution: WorkflowResolution,
  evidence: { professionalVerified: boolean; legalVerified: boolean; enhancedAccessVerified: boolean }
) {
  if (!resolution.permitted || !evidence.professionalVerified) return false;
  if (resolution.service.requiresLegalGate && !evidence.legalVerified) return false;
  if (resolution.service.requiresEnhancedAccess && !evidence.enhancedAccessVerified) return false;
  return true;
}

export function allProviderWorkflowPacks() {
  return PROVIDER_TYPES.map((category) => PROVIDER_WORKFLOW_PACKS[category]);
}
