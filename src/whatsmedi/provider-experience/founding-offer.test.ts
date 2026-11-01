import { describe, expect, it } from 'vitest';
import { FOUNDING_PROVIDER_OFFER, UNIVERSAL_PROVIDER_TRIAL, foundingOfferEligibility, providerTrialFunnelState } from './founding-offer';

describe('Founding 1,000 Providers policy', () => {
  it('keeps the offer separate from the existing 15-day trial and fail-closed for redemption', () => {
    expect(FOUNDING_PROVIDER_OFFER.discountPercent).toBe(50);
    expect(FOUNDING_PROVIDER_OFFER.discountMonths).toBe(12);
    expect(FOUNDING_PROVIDER_OFFER.trialDays).toBe(15);
    expect(FOUNDING_PROVIDER_OFFER.status).toBe('NOT_YET_AVAILABLE');
    expect(UNIVERSAL_PROVIDER_TRIAL.days).toBe(15);
    expect(UNIVERSAL_PROVIDER_TRIAL.startRule).toMatch(/Server-authorized/);
    expect(foundingOfferEligibility('TRIAL_ACTIVE')).toBe(false);
    expect(foundingOfferEligibility('NOT_YET_AVAILABLE')).toBe(false);
    expect(providerTrialFunnelState({ category: 'optical', activationSupported: false, entitlementActive: false })).toBe('RESTRICTED_PREVIEW');
    expect(providerTrialFunnelState({ category: 'doctor', activationSupported: true, entitlementActive: true })).toBe('TRIAL_ACTIVE');
  });
});
