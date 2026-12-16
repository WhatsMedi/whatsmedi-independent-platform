import { describe, expect, it } from 'vitest';
import { counterQrPayload, type CounterQrEvidence } from './counter-qr-payload';

const pharmacyId = '00000000-0000-4000-8000-000000000001';
const qrId = '00000000-0000-4000-8000-000000000002';
const otherId = '00000000-0000-4000-8000-000000000003';
const url = 'https://pharma.whatsmedi.com/p/synthetic-pharmacy';
const fixture: CounterQrEvidence = {
  pharmacyId, qrId, slug: 'synthetic-pharmacy',
  verification: 'verified', credentialsCurrent: true,
  publication: { pharmacyId, qrId, url, status: 'published', approved: true, routeVerified: true },
};
const publication = fixture.publication!;

describe('counter QR payload release prerequisites', () => {
  it('returns only a candidate payload, never print authorization', () => {
    expect(counterQrPayload(fixture)).toEqual({ state: 'payload_ready', payload: url, qrId, printAuthorized: false });
  });
  it('rejects malformed identity and unsafe slug', () => {
    for (const change of [{ pharmacyId: 'bad' }, { qrId: 'bad' }, { slug: '../secret' }, { slug: 'x'.repeat(81) }])
      expect(counterQrPayload({ ...fixture, ...change })).toEqual({ state: 'blocked', reason: 'invalid_identity' });
  });
  it('rejects pending, suspended or stale compliance', () => {
    for (const change of [{ verification: 'pending' }, { verification: 'suspended' }, { credentialsCurrent: false }] as const)
      expect(counterQrPayload({ ...fixture, ...change })).toEqual({ state: 'blocked', reason: 'compliance_required' });
  });
  it('requires an approved and independently verified published route', () => {
    expect(counterQrPayload({ ...fixture, publication: null })).toMatchObject({ state: 'blocked', reason: 'publication_required' });
    for (const change of [{ status: 'draft' }, { status: 'withdrawn' }, { approved: false }, { routeVerified: false }] as const)
      expect(counterQrPayload({ ...fixture, publication: { ...publication, ...change } })).toMatchObject({ state: 'blocked', reason: 'publication_required' });
  });
  it('rejects mismatched pharmacy and QR identifiers', () => {
    for (const change of [{ pharmacyId: otherId }, { qrId: otherId }])
      expect(counterQrPayload({ ...fixture, publication: { ...publication, ...change } })).toMatchObject({ state: 'blocked', reason: 'identity_mismatch' });
  });
  it('rejects private, external and altered destinations', () => {
    for (const candidate of [
      'https://partner.whatsmedi.com/pharmacy/partner',
      'https://pharma.whatsmedi.com/p/another-pharmacy',
      'http://pharma.whatsmedi.com/p/synthetic-pharmacy',
      'https://pharma.whatsmedi.com.evil.test/p/synthetic-pharmacy',
      'https://user@pharma.whatsmedi.com/p/synthetic-pharmacy',
      url + '?redirect=https://evil.test', url + '#private', url + '/',
      'https://pharma.whatsmedi.com:443/p/synthetic-pharmacy',
    ]) expect(counterQrPayload({ ...fixture, publication: { ...publication, url: candidate } })).toMatchObject({ state: 'blocked', reason: 'invalid_destination' });
  });
});
