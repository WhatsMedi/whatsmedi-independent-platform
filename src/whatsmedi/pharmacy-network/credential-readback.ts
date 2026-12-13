/** Read-only projection of existing provider activation records.
 * Call only after canonical owner/account authorization and scoped database read.
 * Never use client claims, private references, document images or reviewer notes.
 */
const credentialTypes = ['drug_licence', 'pharmacist_registration'] as const;
type CredentialState = 'not_submitted' | 'pending_review' | 'verified' | 'rejected' | 'unknown';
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
  const credentials = credentialTypes.map(type => {
    if (!Array.isArray(records)) return { type, status: 'unknown' as const };
    const matches = records.filter(row => row && typeof row === 'object' && row.credential_type === type);
    if (matches.length === 0) return { type, status: 'not_submitted' as const };
    if (matches.length !== 1) return { type, status: 'unknown' as const };
    const value: unknown = matches[0].status;
    const state: CredentialState = value === 'pending_review' || value === 'verified' || value === 'rejected' ? value : 'unknown';
    return { type, status: state };
  });
  const v = status.verification_status, l = status.lifecycle_state;
  return {
    verification: v === 'pending_review' || v === 'verified' || v === 'suspended' ? v : 'unknown',
    lifecycle: l === 'pending_credentials' || l === 'pending_review' || l === 'paused' ? l : 'unknown',
    credentials, regulatoryReadiness: 'not_assessed', publicationAuthorized: false,
  };
}
