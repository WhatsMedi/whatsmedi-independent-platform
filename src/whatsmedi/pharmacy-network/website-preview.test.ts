import { describe, expect, it } from 'vitest';
import { createWebsitePreview, type WebsiteDraft } from './website-preview';
const identity = { accountId: 'synthetic-account', providerId: 'synthetic-provider', slug: 'demo-pharmacy' };
const draft: WebsiteDraft = {
  accountId: identity.accountId, providerId: identity.providerId,
  profile: { legalName: 'Fictional Pharmacy', category: 'retail', premisesAddress: 'Synthetic address', district: 'Gautam Buddha Nagar', pinCode: '201301', jurisdiction: 'IN-UP' },
  licences: [{ number: 'DEMO-LICENCE', holder: 'Fictional holder' }],
  pharmacist: { name: 'Fictional pharmacist', registration: 'DEMO-REGISTRATION' },
  stock: [{ medicine: 'Fictional item', availability: 'unknown' }], stockAsOf: null,
};
describe('private pharmacy website preview', () => {
  it('uses canonical slug and never authorizes publication', () => {
    const r = createWebsitePreview(identity, draft);
    expect(r.proposedPath).toBe('/p/demo-pharmacy');
    expect(r.previewOnly).toBe(true);
    expect(r.publicationAuthorized).toBe(false);
    expect(r.html).toContain('noindex,nofollow');
  });
  it('rejects cross-account and cross-provider input', () => {
    expect(() => createWebsitePreview(identity, { ...draft, accountId: 'other' })).toThrow('TENANT_MISMATCH');
    expect(() => createWebsitePreview(identity, { ...draft, providerId: 'other' })).toThrow('TENANT_MISMATCH');
  });
  it('rejects path injection', () => {
    expect(() => createWebsitePreview({ ...identity, slug: '../admin' }, draft)).toThrow('INVALID_CANONICAL_SLUG');
  });
  it('escapes all draft text and excludes unrelated internal fields', () => {
    const r = createWebsitePreview(identity, { ...draft, profile: { ...draft.profile, legalName: '<script>alert(1)</script>' }, licences: [{number: '<img>', holder: 'A & B', privateReference: 'PRIVATE_OBJECT'}] as unknown as WebsiteDraft['licences'] });
    expect(r.html).toContain('&lt;script&gt;');
    expect(r.html).toContain('&lt;img&gt;');
    expect(r.html).toContain('A &amp; B');
    expect(r.html).not.toContain('<script>');
    expect(r.html).not.toContain('PRIVATE_OBJECT');
    expect(r.html).not.toContain(identity.accountId);
  });
  it('shows hospital price ledger requirement only for hospital drafts', () => {
    expect(createWebsitePreview(identity, draft).html).not.toContain('Separate reviewed price ledger required');
    expect(createWebsitePreview(identity, { ...draft, profile: { ...draft.profile, category: 'hospital_attached' } }).html).toContain('Separate reviewed price ledger required');
  });
  it('withholds photo and identifies unknown stock', () => {
    const {html} = createWebsitePreview(identity, draft);
    expect(html).toContain('Photograph withheld');
    expect(html).toContain('Not confirmed');
    expect(html).toContain('Not live inventory');
  });
  it('rejects unsupported stock status', () => {
    expect(() => createWebsitePreview(identity, { ...draft, stock: [{ medicine: 'Fictional', availability: 'toString' }] as unknown as WebsiteDraft['stock'] })).toThrow('INVALID_AVAILABILITY');
  });
  it('rejects non-UP pharmacy', () => {
    expect(() => createWebsitePreview(identity, { ...draft, profile: { ...draft.profile, jurisdiction: 'IN-DL' } as unknown as WebsiteDraft['profile'] })).toThrow('Outside pilot scope');
  });
});
