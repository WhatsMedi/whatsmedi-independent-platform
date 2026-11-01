import { describe, expect, it } from 'vitest';
import { FOUNDING_PROVIDER_OFFER, foundingOfferEligibility } from './founding-offer';

describe('Founding 1,000 Providers policy', () => {
  it('keeps the offer separate from the existing 15-day trial and fail-closed for redemption', () => {
    expect(FOUNDING_PROVIDER_OFFER.discountPercent).toBe(50);
    expect(FOUNDING_PROVIDER_OFFER.discountMonths).toBe(12);
    expect(FOUNDING_PROVIDER_OFFER.trialDays).toBe(15);
    expect(FOUNDING_PROVIDER_OFFER.status).toBe('NOT_YET_AVAILABLE');
    expect(foundingOfferEligibility('TRIAL_ACTIVE')).toBe(false);
    expect(foundingOfferEligibility('NOT_YET_AVAILABLE')).toBe(false);
  });
});
