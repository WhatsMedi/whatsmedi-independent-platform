import { describe, expect, it } from 'vitest';
import { assessPublication, isTechnologyOperation, type PublicationEvidence, type PublicationContext } from './publication-policy';
const evidence: PublicationEvidence = {
  accountId: 'demo-account', providerId: 'demo-provider', snapshotId: 'demo-snapshot',
  jurisdiction: 'IN-UP', circulars: 'approved', hostedUrl: 'approved',
  credentialReview: 'approved', disclosureReview: 'approved', publicationConsent: 'approved',
  reviewedSnapshotId: 'demo-snapshot', consentedSnapshotId: 'demo-snapshot',
  stockAsOf: '2026-12-12T10:00:00Z', maxStockAgeHours: 168,
};
const context: PublicationContext = {
  accountId: 'demo-account', providerId: 'demo-provider', now: '2026-12-13T10:00:00Z',
  productionPublishingEnabled: true,
};
describe('WPN offline publication policy (synthetic evidence only)', () => {
  it('allows a synthetic fully approved matching snapshot', () => {
    expect(assessPublication(evidence, context)).toEqual({ allowed: true, blockers: [] });
  });
  it('blocks disabled production publishing', () => {
    expect(assessPublication(evidence, { ...context, productionPublishingEnabled: false }).blockers).toContain('PUBLISHING_DISABLED');
  });
  it('blocks unapproved regulatory evidence', () => {
    expect(assessPublication({ ...evidence, circulars: 'pending', hostedUrl: 'pending' }, context).blockers)
      .toEqual(expect.arrayContaining(['CIRCULARS_UNAPPROVED', 'HOSTED_URL_UNAPPROVED']));
  });
  it('blocks cross-account and cross-provider use', () => {
    for (const patch of [{ accountId: 'other' }, { providerId: 'other' }]) {
      expect(assessPublication(evidence, { ...context, ...patch }).blockers).toContain('TENANT_MISMATCH');
    }
  });
  it('blocks outside Uttar Pradesh', () => {
    expect(assessPublication({ ...evidence, jurisdiction: 'IN-DL' }, context).allowed).toBe(false);
  });
  it('requires all review and consent to be bound to the snapshot', () => {
    expect(assessPublication({ ...evidence, reviewedSnapshotId: 'old', consentedSnapshotId: 'old' }, context).blockers).toContain('SNAPSHOT_MISMATCH');
    expect(assessPublication({ ...evidence, publicationConsent: 'pending' }, context).allowed).toBe(false);
  });
  it('rejects stale, invalid and future stock timestamps', () => {
    for (const stockAsOf of ['2026-12-01T00:00:00Z', 'invalid', '2026-12-14T00:00:00Z']) {
      expect(assessPublication({ ...evidence, stockAsOf }, context).blockers).toContain('STOCK_STALE_OR_INVALID');
    }
  });
  it('enforces the provisional weekly ceiling and exact expiry boundary', () => {
    expect(assessPublication({ ...evidence, maxStockAgeHours: 169 }, context).blockers).toContain('STOCK_STALE_OR_INVALID');
    expect(assessPublication({ ...evidence, stockAsOf: '2026-12-06T10:00:00Z' }, context).blockers).toContain('STOCK_STALE_OR_INVALID');
    expect(assessPublication({ ...evidence, stockAsOf: '2026-12-06T10:00:00.001Z' }, context).allowed).toBe(true);
    expect(assessPublication({ ...evidence, maxStockAgeHours: 24 }, context).blockers).toContain('STOCK_STALE_OR_INVALID');
  });
  it('allows only named technology operations, denying unknown and commerce operations', () => {
    expect(isTechnologyOperation('import_stock_draft')).toBe(true);
    for (const action of ['order', 'payment', 'dispense', 'delivery', 'prescription_route', 'publish', 'unknown']) {
      expect(isTechnologyOperation(action)).toBe(false);
    }
  });
});
