import { describe, expect, it } from 'vitest';
import { approvedPublicFields, projectApprovedPublicPresence, publicPresencePath, buildProviderVisitingCard } from './public-presence-policy';

const now = Date.parse('2026-12-18T00:00:00Z');
const evidence = {
  publicId: 'a'.repeat(32), revision: 2, approvedRevision: 2, consentRevision: 2,
  consentWithdrawn: false, ownerId: '11111111-1111-1111-1111-111111111111',
  reviewerId: '22222222-2222-2222-2222-222222222222', publicationState: 'published',
  lifecycleState: 'pending_review', verificationStatus: 'verified', professionalVerification: 'verified',
  verificationExpiresAt: '2026-12-19T00:00:00Z', publicListingEnabled: true,
  fields: { displayName: 'Demo Clinic', providerType: 'CLINIC' },
};
describe('public presence release policy', () => {
  it('projects only approved public data, not authority or identity internals', () => {
    expect(projectApprovedPublicPresence(evidence, now)).toEqual({publicId: evidence.publicId, ...evidence.fields});
  });
  it('fails closed on disabled listing, pause, suspension, expiry, or missing verification', () => {
    for (const override of [{publicListingEnabled:false}, {lifecycleState:'paused'}, {verificationStatus:'suspended'}, {professionalVerification:'not_verified'}, {verificationExpiresAt:'2026-12-18T00:00:00Z'}, {verificationExpiresAt:'invalid'}, {publicationState:'draft'}]) {
      expect(projectApprovedPublicPresence({...evidence,...override},now)).toBeNull();
    }
  });
  it('requires consent and independent approval for the exact revision', () => {
    for (const override of [{consentWithdrawn:true}, {consentRevision:1}, {approvedRevision:1}, {reviewerId:evidence.ownerId}, {reviewerId:null}, {revision:0}]) {
      expect(projectApprovedPublicPresence({...evidence,...override},now)).toBeNull();
    }
  });
  it('rejects extra data, malformed names and private identifiers', () => {
    expect(approvedPublicFields({...evidence.fields, accountId:'private'})).toBeNull();
    expect(approvedPublicFields({displayName:'bad\nname',providerType:'CLINIC'})).toBeNull();
    expect(approvedPublicFields({displayName:'Pharmacy',providerType:'PHARMACY'})).toBeNull();
    expect(publicPresencePath('../provider/private')).toBeNull();
    expect(publicPresencePath(evidence.ownerId)).toBeNull();
  });
  it('exports an escaped visiting card only for the exact approved HTTPS destination', () => {
    const profile = projectApprovedPublicPresence(evidence,now)!;
    const origin = 'https://example.invalid';
    const target = origin + publicPresencePath(profile.publicId);
    const card = buildProviderVisitingCard({...profile,displayName:'Demo, Clinic; Group'},target,origin);
    expect(card).toContain('FN:Demo\\, Clinic\\; Group');
    expect(card).toContain('URL:'+target);
    expect(card).not.toContain(evidence.ownerId);
    for (const invalid of ['https://evil.invalid/connect/'+profile.publicId,origin+'/provider/private',target+'?x=1',target+'#x','http://example.invalid/connect/'+profile.publicId]) {
      expect(buildProviderVisitingCard(profile,invalid,origin)).toBeNull();
    }
  });
  it('folds long Unicode vCard values within 75 UTF-8 bytes', () => {
    const profile = projectApprovedPublicPresence(evidence,now)!;
    const origin = 'https://example.invalid';
    const card = buildProviderVisitingCard({...profile,displayName:'स्वास्थ्य'.repeat(12)},origin+publicPresencePath(profile.publicId),origin)!;
    expect(card.split('\r\n').every(line=>new TextEncoder().encode(line).length<=75)).toBe(true);
  });
});
