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

export type ProviderCapabilityState = 'AVAILABLE_IN_CONTRACT' | 'RESTRICTED_PREVIEW' | 'EARLY_ACCESS';

export type UniversalProviderProfile = Readonly<{
  slug: string;
  label: string;
  providerType: ProviderType | null;
  state: ProviderCapabilityState;
  structure: readonly string[];
  process: readonly string[];
  outcomes: readonly string[];
  evidence: readonly string[];
  conversion: readonly string[];
  continuity: readonly string[];
  requiredCredentials: readonly string[];
  workflowIds: readonly string[];
}>;

const profileFor = (category: typeof PROVIDER_ONBOARDING_CATEGORIES[number]): UniversalProviderProfile => {
  const providerType = category.providerType;
  const pack = providerType ? PROVIDER_WORKFLOW_PACKS[providerType] : null;
  const registry = providerType ? PROVIDER_TYPE_REGISTRY[providerType] : null;
  const supported = Boolean(pack && registry);

  return {
    slug: category.slug,
    label: category.label,
    providerType,
    state: supported ? 'AVAILABLE_IN_CONTRACT' : 'RESTRICTED_PREVIEW',
    structure: [...UNIVERSAL_PROVIDER_STACK],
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
  };
};

/** One canonical ordered profile list for all fourteen public categories. */
export const UNIVERSAL_PROVIDER_PROFILES: readonly UniversalProviderProfile[] =
  PROVIDER_ONBOARDING_CATEGORIES.map(profileFor);

export function universalProviderProfile(slug: string) {
  return UNIVERSAL_PROVIDER_PROFILES.find((profile) => profile.slug === slug) ?? null;
}
