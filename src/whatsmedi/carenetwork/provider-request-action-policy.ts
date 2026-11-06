import {
  PROVIDER_WORKFLOW_PACKS,
  type WorkflowService,
} from './provider-workflow-packs'
import {
  isProviderType,
  type ProviderType,
} from '../provider-experience/provider-type-registry'
import {
  PROVIDER_REQUEST_ACTIONS,
  type ProviderRequestAction,
} from './service'

export type SeekerProviderCategory =
  | 'IMAGING'
  | 'OPTICAL'
  | 'PHYSIOTHERAPY'
  | 'NURSING'
  | 'SPECIALTY_CARE'

export type ProviderRequestActionPolicy = Readonly<{
  category: SeekerProviderCategory
  /** Canonical governed types; public discovery labels cannot grant authority. */
  providerTypes: readonly ProviderType[]
  allowedRequestTypes: readonly string[]
  requiredVerification: 'independent_professional_or_facility_review'
  allowedActions: readonly ProviderRequestAction[]
  consentRequirements: readonly ('appointment_booking' | 'care_coordination')[]
  /** A closed policy list; generic specialty labels never create authority. */
  specialtyCodes: readonly string[]
  serviceability: 'verified_service_location_required'
  safetyEscalation: string
  secureWebRequired: true
  prohibitedActions: readonly string[]
  status: 'SUPPORTED' | 'RESTRICTED_PENDING_POLICY'
}>

const workflowServices = (providerType: ProviderType): readonly WorkflowService[] =>
  PROVIDER_WORKFLOW_PACKS[providerType].services

const governedActions = [...PROVIDER_REQUEST_ACTIONS] as const

/**
 * Category policy is deliberately declarative and derives service identifiers
 * from the existing J4 packs. It does not enable a channel, create a provider,
 * or make a category commercially live.
 */
export const SEEKER_PROVIDER_ACTION_POLICIES: Readonly<
  Record<SeekerProviderCategory, ProviderRequestActionPolicy>
> = {
  IMAGING: {
    category: 'IMAGING',
    providerTypes: ['IMAGING_CENTRE'],
    allowedRequestTypes: workflowServices('IMAGING_CENTRE').map((service) => service.id),
    requiredVerification: 'independent_professional_or_facility_review',
    allowedActions: governedActions,
    // Gate 5 provider actions are bound to the existing appointment-booking
    // consent RPC. Care-coordination alone must not overstate this authority.
    consentRequirements: ['appointment_booking'],
    specialtyCodes: [],
    serviceability: 'verified_service_location_required',
    safetyEscalation: 'Escalate reporting, archive, or clinical interpretation to qualified imaging governance.',
    secureWebRequired: true,
    prohibitedActions: ['diagnostic interpretation', 'archive/report adapter activation', 'unverified fulfilment'],
    status: 'SUPPORTED',
  },
  OPTICAL: {
    category: 'OPTICAL',
    providerTypes: ['OPTICAL_PRACTICE', 'OPTOMETRIST'],
    allowedRequestTypes: [
      ...workflowServices('OPTICAL_PRACTICE').map((service) => service.id),
      ...workflowServices('OPTOMETRIST').map((service) => service.id),
    ],
    requiredVerification: 'independent_professional_or_facility_review',
    allowedActions: governedActions,
    consentRequirements: ['appointment_booking'],
    specialtyCodes: ['optometry'],
    serviceability: 'verified_service_location_required',
    safetyEscalation: 'Escalate red-flag eye symptoms and clinical judgement to qualified human care; no diagnosis or prescription change is automated.',
    secureWebRequired: true,
    prohibitedActions: ['autonomous_diagnosis', 'autonomous_prescription_change', 'commercial_or_regulated_fulfilment'],
    status: 'SUPPORTED',
  },
  PHYSIOTHERAPY: {
    category: 'PHYSIOTHERAPY',
    providerTypes: ['PHYSIOTHERAPIST'],
    allowedRequestTypes: workflowServices('PHYSIOTHERAPIST').map((service) => service.id),
    requiredVerification: 'independent_professional_or_facility_review',
    allowedActions: governedActions,
    consentRequirements: ['appointment_booking'],
    specialtyCodes: [],
    serviceability: 'verified_service_location_required',
    safetyEscalation: 'Escalate treatment, records, and scope questions to the registered physiotherapist.',
    secureWebRequired: true,
    prohibitedActions: ['clinical-record adapter activation', 'unverified completion'],
    status: 'SUPPORTED',
  },
  NURSING: {
    category: 'NURSING',
    providerTypes: ['NURSING_PROVIDER'],
    allowedRequestTypes: workflowServices('NURSING_PROVIDER').map((service) => service.id),
    requiredVerification: 'independent_professional_or_facility_review',
    allowedActions: governedActions,
    consentRequirements: ['appointment_booking'],
    specialtyCodes: [],
    serviceability: 'verified_service_location_required',
    safetyEscalation: 'Escalate nursing scope, dispatch, and record requests to nursing governance.',
    secureWebRequired: true,
    prohibitedActions: ['dispatch activation', 'nursing-record adapter activation', 'unverified completion'],
    status: 'SUPPORTED',
  },
  SPECIALTY_CARE: {
    category: 'SPECIALTY_CARE',
    providerTypes: ['SPECIALTY_CARE', 'MENTAL_HEALTH_PROFESSIONAL'],
    allowedRequestTypes: [
      ...workflowServices('SPECIALTY_CARE').map((service) => service.id),
      ...workflowServices('MENTAL_HEALTH_PROFESSIONAL').map((service) => service.id),
    ],
    requiredVerification: 'independent_professional_or_facility_review',
    allowedActions: governedActions,
    consentRequirements: ['appointment_booking'],
    specialtyCodes: [
      'cardiology', 'dermatology', 'endocrinology', 'orthopaedics', 'ent',
      'ophthalmology', 'gastroenterology', 'neurology', 'psychiatry', 'optometry',
    ],
    serviceability: 'verified_service_location_required',
    safetyEscalation: 'Only a named specialty/service binding is eligible; clinical decisions and unknown specialties require qualified human escalation.',
    secureWebRequired: true,
    prohibitedActions: ['generic_specialty_authorization', 'crisis-service activation', 'clinical-record adapter activation'],
    status: 'SUPPORTED',
  },
}

export type ProviderRequestActionPolicyDecision =
  | Readonly<{ permitted: true; policy: ProviderRequestActionPolicy }>
  | Readonly<{
      permitted: false
      reason:
        | 'unknown_provider_type'
        | 'category_restricted'
        | 'action_not_permitted'
    }>

/**
 * The server-derived provider type selects the policy. A public category, URL,
 * caller-supplied actor, or arbitrary capability never does.
 */
export function authorizeProviderRequestActionPolicy(
  providerType: unknown,
  action: ProviderRequestAction
): ProviderRequestActionPolicyDecision {
  if (!isProviderType(providerType)) return { permitted: false, reason: 'unknown_provider_type' }
  const policy = Object.values(SEEKER_PROVIDER_ACTION_POLICIES).find((candidate) =>
    candidate.providerTypes.includes(providerType)
  )
  if (!policy) return { permitted: false, reason: 'category_restricted' }
  if (policy.status !== 'SUPPORTED') return { permitted: false, reason: 'category_restricted' }
  return policy.allowedActions.includes(action)
    ? { permitted: true, policy }
    : { permitted: false, reason: 'action_not_permitted' }
}
