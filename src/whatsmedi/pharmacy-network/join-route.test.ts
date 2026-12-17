import { describe, expect, it } from 'vitest';
import { pharmacyHostPath } from '../pharmacy/host-routing';
import { isEarlyAccessConfigured } from '../early-access/availability';
describe('UP pharmacy interest route', () => {
  it('maps only the intended host and exact join path', () => {
    expect(pharmacyHostPath('pharmacy.whatsmedi.com','/join')).toBe('/join-pharmacy');
    expect(pharmacyHostPath('partner.whatsmedi.com','/join')).toBeNull();
    expect(pharmacyHostPath('example.invalid','/join')).toBeNull();
    expect(pharmacyHostPath('pharmacy.whatsmedi.com','/join/other')).toBeNull();
    expect(pharmacyHostPath('pharmacy.whatsmedi.com','/api/v1/early-access/registrations')).toBeNull();
  });
  it('keeps existing pharmacy and partner workspace paths', () => {
    expect(pharmacyHostPath('pharmacy.whatsmedi.com','/')).toBe('/pharmacy');
    expect(pharmacyHostPath('partner.whatsmedi.com','/')).toBe('/pharmacy/partner');
  });
  it('does not enable collection in production or incomplete configuration', () => {
    expect(isEarlyAccessConfigured({VERCEL_ENV:'production',EARLY_ACCESS_COLLECTION_ENABLED:'true'})).toBe(false);
    expect(isEarlyAccessConfigured({VERCEL_ENV:'preview'})).toBe(false);
  });
});
