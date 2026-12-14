import { describe, expect, it } from 'vitest';
import { draftSlug, parsePharmacyDraft } from './registry-draft';
const sample = {
  legalName: '  Fictional Pharmacy  ', category: 'retail',
  premisesAddress: 'Synthetic address', district: 'Gautam Buddha Nagar',
  pinCode: '201301', jurisdiction: 'IN-UP',
};
describe('pharmacy registry draft (synthetic)', () => {
  it('normalizes a retail draft', () => expect(parsePharmacyDraft(sample).legalName).toBe('Fictional Pharmacy'));
  it('accepts a hospital draft', () => expect(parsePharmacyDraft({ ...sample, category: 'hospital_attached' }).category).toBe('hospital_attached'));
  it('rejects other jurisdictions and categories', () => {
    expect(() => parsePharmacyDraft({ ...sample, jurisdiction: 'IN-DL' })).toThrow();
    expect(() => parsePharmacyDraft({ ...sample, category: 'wholesale' })).toThrow();
  });
  it('rejects missing, oversized or control-character fields', () => {
    for (const legalName of ['', 'x'.repeat(201), 'x\u0000y', null])
      expect(() => parsePharmacyDraft({ ...sample, legalName })).toThrow();
  });
  it('rejects malformed PIN codes', () => {
    for (const pinCode of ['012345', '12345', '1234567', 201301, 'abc123'])
      expect(() => parsePharmacyDraft({ ...sample, pinCode })).toThrow();
  });
  it('rejects client supplied tenant identity and approval state', () => {
    for (const key of ['accountId', 'providerId', 'draftId', 'verified', 'publicSlug', 'status'])
      expect(() => parsePharmacyDraft({ ...sample, [key]: 'spoofed' })).toThrow();
  });
  it('generates a stable opaque slug', () => {
    expect(draftSlug('12345678-1234-4abc-8abc-123456789abc')).toBe('ph-1234567812344abc8abc123456789abc');
    expect(draftSlug('12345678-1234-4ABC-8ABC-123456789ABC')).toBe('ph-1234567812344abc8abc123456789abc');
  });
  it('rejects malformed identity values', () => {
    for (const id of ['demo', '../pharmacy', '12345678-1234-1abc-8abc-123456789abc'])
      expect(() => draftSlug(id)).toThrow();
  });
});
