import { describe, expect, it } from 'vitest';
import { prepareSyntheticCounterPoster } from './counter-poster';
const identity = { accountId: 'synthetic-account', providerId: 'synthetic-provider', qrId: '12345678-1234-4abc-8abc-123456789abc', slug: 'demo-pharmacy', partnerId: 'WM-PH-GNB-000001' };
const context = { accountId: identity.accountId, providerId: identity.providerId, synthetic: true } as const;
describe('private synthetic counter poster', () => {
  it('reuses identity and separates destinations', () => {
    const p = prepareSyntheticCounterPoster(identity, context);
    expect(p.existingQrId).toBe(identity.qrId);
    expect(p.partnerId).toBe(identity.partnerId);
    expect(p.disclosure.payload).toBe('https://pharmacy.example.invalid/p/demo-pharmacy');
    expect(p.seeker.payload).toBe('https://ask.example.invalid/');
    expect(p.displayStatus).toBe('DRAFT_NOT_FOR_DISPLAY');
    expect(p.publicationAuthorized).toBe(false);
  });
  it('rejects cross-tenant and cross-provider input', () => {
    expect(() => prepareSyntheticCounterPoster(identity, { ...context, accountId: 'other' })).toThrow('TENANT_MISMATCH');
    expect(() => prepareSyntheticCounterPoster(identity, { ...context, providerId: 'other' })).toThrow('TENANT_MISMATCH');
  });
  it('rejects path injection and invalid identity fields', () => {
    for (const patch of [{ slug: '../admin' }, { qrId: 'bad' }, { partnerId: 'invalid' }])
      expect(() => prepareSyntheticCounterPoster({ ...identity, ...patch }, context)).toThrow('INVALID_IDENTITY');
  });
  it('rejects non-synthetic mode even at runtime', () => {
    expect(() => prepareSyntheticCounterPoster(identity, { ...context, synthetic: false } as unknown as typeof context)).toThrow('SYNTHETIC_ONLY');
  });
});
