/**
 * Founding 1,000 Providers policy. This is descriptive policy only until an
 * approved subscription/award schema and billing adapter exist. No client
 * input can turn this into an entitlement.
 */
export const FOUNDING_PROVIDER_OFFER = {
  id: 'WM-FOUNDING-1000-2026',
  name: 'Founding 1,000 Providers',
  eligibleOrganizationLimit: 1000,
  discountPercent: 50,
  discountMonths: 12,
  trialDays: 15,
  status: 'NOT_YET_AVAILABLE',
  eligibility: 'Server-verified provider organisation, approved category and authorised organisation membership.',
  terms: 'Eligible subscription fees only. Taxes, third-party messaging/API fees, usage charges, pharmacy transaction fees and setup/services may be excluded. Standard applicable pricing thereafter.',
} as const;

export const UNIVERSAL_PROVIDER_TRIAL = {
  name: '15-Day Free Trial for Every Healthcare Provider',
  days: 15,
  supportedEntitlement: 'digital_clinic',
  unsupportedCategoryState: 'RESTRICTED_PREVIEW_OR_EARLY_ACCESS',
  startRule: 'Server-authorized activation only; signup and marketing visits never start the clock.',
} as const;

export type FoundingProviderOfferStatus =
  | 'TRIAL_ACTIVE'
  | 'PROMO_ELIGIBLE'
  | 'PROMO_RESERVED'
  | 'PROMO_AWARDED'
  | 'PAID_ACTIVE'
  | 'NOT_YET_AVAILABLE';

/** Never infer eligibility from URL parameters, category or client state. */
export function foundingOfferEligibility(status: FoundingProviderOfferStatus) {
  return status === 'PROMO_ELIGIBLE' || status === 'PROMO_RESERVED' || status === 'PROMO_AWARDED';
}

export type ProviderTrialFunnelState = 'TRIAL_ELIGIBLE' | 'TRIAL_ACTIVE' | 'RESTRICTED_PREVIEW' | 'EARLY_ACCESS';

/** A category can enter the funnel, but only a governed activation creates entitlement. */
export function providerTrialFunnelState(input: { category: string; activationSupported: boolean; entitlementActive: boolean }): ProviderTrialFunnelState {
  if (!input.activationSupported) return 'RESTRICTED_PREVIEW';
  if (input.entitlementActive) return 'TRIAL_ACTIVE';
  return 'TRIAL_ELIGIBLE';
}

