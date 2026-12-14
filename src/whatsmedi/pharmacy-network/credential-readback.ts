/** Read-only projection of existing provider activation records.
 * Call only after canonical owner/account authorization and scoped database read.
 * Never use client claims, private references, document images or reviewer notes.
 */
const credentialTypes = ['drug_licence', 'pharmacist_registration'] as const;
type CredentialState = 'not_submitted' | 'pending_review' | 'approved' | 'rejected' | 'correction_requested' | 'expired' | 'unknown';
export type PharmacyCredentialReadback = {
  verification: 'pending_review' | 'verified' | 'suspended' | 'unknown';
  lifecycle: 'pending_credentials' | 'pending_review' | 'paused' | 'unknown';
  credentials: { type: typeof credentialTypes[number]; status: CredentialState }[];
  regulatoryReadiness: 'not_assessed';
  publicationAuthorized: false;
};
export function projectPharmacyCredentials(status: Record<string, unknown>): PharmacyCredentialReadback {
  if (status.provider_type !== 'PHARMACY' || status.public_listing_enabled !== false || status.regulated_services_enabled !== false)
    throw new Error('CONTROLLED_PHARMACY_REQUIRED');
  const records = status.credentials;
  const credentials = credentialTypes.map((type): PharmacyCredentialReadback['credentials'][number] => {
    if (!Array.isArray(records)) return { type, status: 'unknown' as const };
    const matches = records.filter(row => row && typeof row === 'object' && row.credential_type === type);
    if (matches.length === 0) return { type, status: 'not_submitted' as const };
    if (matches.length !== 1) return { type, status: 'unknown' as const };
    // Independent document review updates review_status, not the legacy
    // reference status. Never promote a reference-only 'verified' claim.
    const value: unknown = matches[0].review_status;
    if (value === 'pending_review') return { type, status: value };
    if (value === 'approved' || value === 'rejected' || value === 'correction_requested' || value === 'expired') {
      if (!Array.isArray(status.documents)) return { type, status: 'unknown' as const };
      const docs = status.documents.filter(row => row && typeof row === 'object' && row.credential_type === type);
      const current = docs.filter(row => ['pending_review','approved','correction_requested'].includes(row.status));
      if (current.length > 1) return { type, status: 'unknown' as const };
      if (value === 'approved' || value === 'correction_requested')
        return { type, status: current.length === 1 && current[0].status === value ? value : 'unknown' as const };
      return { type, status: current.length === 0 && docs.some(row => row.status === value) ? value : 'unknown' as const };
    }
    return { type, status: matches[0].status === 'pending_review' && value === undefined ? 'pending_review' as const : 'unknown' as const };
  });
  const v = status.verification_status, l = status.lifecycle_state;
  return {
    verification: v === 'pending_review' || v === 'verified' || v === 'suspended' ? v : 'unknown',
    lifecycle: l === 'pending_credentials' || l === 'pending_review' || l === 'paused' ? l : 'unknown',
    credentials, regulatoryReadiness: 'not_assessed', publicationAuthorized: false,
  };
}
