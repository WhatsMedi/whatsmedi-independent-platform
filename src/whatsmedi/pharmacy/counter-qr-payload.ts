/**
 * Counter QR payload contract. No QR is rendered, printed, published or
 * activated here. Call only with current server-derived publication evidence;
 * this pure function is not an authorisation or release authority.
 *
 * The /p/<slug> path on pharma.whatsmedi.com is a proposed public route,
 * not an existing route. Its resolver and approval must be implemented
 * and independently tested before evidence can be issued.
 */
export type CounterQrEvidence = Readonly<{
  pharmacyId: string;
  qrId: string;
  slug: string;
  verification: 'verified' | 'pending' | 'suspended';
  credentialsCurrent: boolean;
  publication: Readonly<{
    pharmacyId: string;
    qrId: string;
    url: string;
    status: 'published' | 'draft' | 'withdrawn';
    approved: boolean;
    routeVerified: boolean;
  }> | null;
}>;

export type CounterQrPayload =
  | Readonly<{ state: 'blocked'; reason: 'invalid_identity' | 'compliance_required' | 'publication_required' | 'identity_mismatch' | 'invalid_destination' }>
  | Readonly<{ state: 'payload_ready'; payload: string; qrId: string; printAuthorized: false }>;

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function counterQrPayload(evidence: CounterQrEvidence): CounterQrPayload {
  if (!uuid.test(evidence.pharmacyId) || !uuid.test(evidence.qrId) ||
      !slugPattern.test(evidence.slug) || evidence.slug.length > 80)
    return { state: 'blocked', reason: 'invalid_identity' };
  if (evidence.verification !== 'verified' || evidence.credentialsCurrent !== true)
    return { state: 'blocked', reason: 'compliance_required' };
  const publication = evidence.publication;
  if (!publication || publication.status !== 'published' ||
      publication.approved !== true || publication.routeVerified !== true)
    return { state: 'blocked', reason: 'publication_required' };
  if (publication.pharmacyId !== evidence.pharmacyId || publication.qrId !== evidence.qrId)
    return { state: 'blocked', reason: 'identity_mismatch' };
  const expected = 'https://pharma.whatsmedi.com/p/' + evidence.slug;
  // Exact comparison rejects credentials, ports, redirects, query strings,
  // fragments, alternate hosts, and generic authenticated partner pages.
  if (publication.url !== expected)
    return { state: 'blocked', reason: 'invalid_destination' };
  return { state: 'payload_ready', payload: expected, qrId: evidence.qrId, printAuthorized: false };
}
