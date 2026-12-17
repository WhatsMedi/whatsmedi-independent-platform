import { describe, expect, it } from 'vitest';
import { assessReadiness, type ReadinessEvidence } from './regulatory-readiness';
const ctx = { accountId: 'synthetic-account', providerId: 'synthetic-provider', now: '2026-12-13T00:00:00Z' };
const evidence: ReadinessEvidence = {
  accountId: ctx.accountId, providerId: ctx.providerId, jurisdiction: 'IN-UP', category: 'retail',
  identity: 'approved', licence: 'approved', premises: 'approved', pharmacist: 'approved',
  pharmacistPhoto: 'approved', photoPublicationAuthority: 'approved',
  stockReview: 'approved', stockAsOf: '2026-12-12T00:00:00Z',
  hospitalPriceReview: 'pending', websiteReview: 'approved', counterQrReview: 'approved',
};
describe('provisional UP pharmacy readiness', () => {
  it('never authorizes publication even with a complete checklist', () => {
    const r = assessReadiness(evidence, ctx);
    expect(r.checklistProgressPercent).toBe(100);
    expect(r.regulatoryRulesVerified).toBe(false);
    expect(r.publicationAuthorized).toBe(false);
  });
  it('adds hospital price review only for hospital category', () => {
    const r = assessReadiness({ ...evidence, category: 'hospital_attached' }, ctx);
    expect(r.items.find(i => i.id === 'hospital_prices')?.status).toBe('pending_review');
    expect(r.total).toBe(10);
    expect(r.reviewed).toBe(9);
  });
  it('rejects mismatched tenant, provider and jurisdiction', () => {
    expect(() => assessReadiness({ ...evidence, accountId: 'other' }, ctx)).toThrow('TENANT_MISMATCH');
    expect(() => assessReadiness({ ...evidence, providerId: 'other' }, ctx)).toThrow('TENANT_MISMATCH');
    expect(() => assessReadiness({ ...evidence, jurisdiction: 'IN-DL' }, ctx)).toThrow('OUTSIDE_PILOT_SCOPE');
  });
  it('requires actual observation date and rejects future or malformed dates', () => {
    const status = (stockAsOf: string | null) => assessReadiness({ ...evidence, stockAsOf }, ctx).items.find(i => i.id === 'stock')?.status;
    expect(status(null)).toBe('missing');
    expect(status('2026-12-14T00:00:00Z')).toBe('blocked');
    expect(status('2026-12-12')).toBe('blocked');
  });
  it('flags stock at the provisional seven day threshold', () => {
    const r = assessReadiness({ ...evidence, stockAsOf: '2026-12-06T00:00:00Z' }, ctx);
    expect(r.items.find(i => i.id === 'stock')?.status).toBe('stale');
  });
  it('does not mask rejected review with stale status', () => {
    const r = assessReadiness({ ...evidence, stockReview: 'rejected', stockAsOf: '2026-12-01T00:00:00Z' }, ctx);
    expect(r.items.find(i => i.id === 'stock')?.status).toBe('blocked');
  });
  it('requires separate photograph publication authority', () => {
    const r = assessReadiness({ ...evidence, photoPublicationAuthority: 'pending' }, ctx);
    expect(r.items.find(i => i.id === 'photo_authority')?.status).toBe('pending_review');
    expect(r.checklistProgressPercent).toBeLessThan(100);
  });
  it('rejects invalid clock', () => {
    expect(() => assessReadiness(evidence, { ...ctx, now: 'not-a-date' })).toThrow('INVALID_CLOCK');
  });
});
