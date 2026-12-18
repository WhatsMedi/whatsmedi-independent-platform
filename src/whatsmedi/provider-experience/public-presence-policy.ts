/** Pure publication policy. Server-side persisted authority must supply every input.
 * Never call with client assertions. The current schema prohibits public listing.
 */
export type PublicProviderFields = Readonly<{
  displayName: string;
  providerType: 'DOCTOR' | 'CLINIC' | 'HOSPITAL';
}>;

type PublicationEvidence = {
  publicId: unknown;
  revision: unknown;
  approvedRevision: unknown;
  consentRevision: unknown;
  consentWithdrawn: unknown;
  ownerId: unknown;
  reviewerId: unknown;
  publicationState: unknown;
  lifecycleState: unknown;
  verificationStatus: unknown;
  professionalVerification: unknown;
  verificationExpiresAt: unknown;
  publicListingEnabled: unknown;
  fields: unknown;
};

const publicIdPattern = /^[0-9a-f]{32}$/;
const actorPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const validRevision = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value > 0;

export function approvedPublicFields(value: unknown): PublicProviderFields | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const fields = value as Record<string, unknown>;
  // Reject unknown fields rather than risk exposing private data.
  if (Object.keys(fields).sort().join(',') !== 'displayName,providerType') return null;
  const name = fields.displayName;
  const type = fields.providerType;
  if (typeof name !== 'string' || name !== name.trim() || name.length < 2 || name.length > 120 || /[\x00-\x1f\x7f\u2028\u2029<>]/u.test(name)) return null;
  if (type !== 'DOCTOR' && type !== 'CLINIC' && type !== 'HOSPITAL') return null;
  return { displayName: name, providerType: type };
}

/** No public result unless the exact revision is consented, independently approved,
 * explicitly enabled, active, and currently professionally verified.
 */
export function projectApprovedPublicPresence(evidence: PublicationEvidence, nowMs: number) {
  if (evidence.publicListingEnabled !== true || evidence.publicationState !== 'published' ||
      evidence.lifecycleState !== 'pending_review' || evidence.verificationStatus !== 'verified' ||
      evidence.professionalVerification !== 'verified' || evidence.consentWithdrawn !== false) return null;
  if (!validRevision(evidence.revision) || evidence.approvedRevision !== evidence.revision ||
      evidence.consentRevision !== evidence.revision) return null;
  if (typeof evidence.ownerId !== 'string' || !actorPattern.test(evidence.ownerId) ||
      typeof evidence.reviewerId !== 'string' || !actorPattern.test(evidence.reviewerId) ||
      evidence.ownerId.toLowerCase() === evidence.reviewerId.toLowerCase()) return null;
  if (!Number.isFinite(nowMs) || typeof evidence.verificationExpiresAt !== 'string') return null;
  const expiry = Date.parse(evidence.verificationExpiresAt);
  if (!Number.isFinite(expiry) || expiry <= nowMs) return null;
  if (typeof evidence.publicId !== 'string' || !publicIdPattern.test(evidence.publicId)) return null;
  const fields = approvedPublicFields(evidence.fields);
  if (!fields) return null;
  return { publicId: evidence.publicId, ...fields };
}

/** The address is a proposed route contract, NOT an existing or approved live route.
 * Only a server-validated destination may be used to create an export.
 */
export function publicPresencePath(publicId: unknown) {
  return typeof publicId === 'string' && publicIdPattern.test(publicId)
    ? '/connect/' + publicId : null;
}

function escapeCardValue(value: string) {
  return value.replaceAll('\\', '\\\\').replaceAll(';', '\\;').replaceAll(',', '\\,');
}

/** Export only the minimum approved data. Caller must recheck publication and
 * destination at request time. No phone, email, clinical data or account IDs.
 * vCard 3.0 lines are folded at 75 UTF-8 octets.
 */
export function buildProviderVisitingCard(profile: NonNullable<ReturnType<typeof projectApprovedPublicPresence>>, destination: string, approvedOrigin: string) {
  const path = publicPresencePath(profile.publicId);
  const fields = approvedPublicFields({displayName: profile.displayName, providerType: profile.providerType});
  if (!path || !fields) return null;
  try {
    const origin = new URL(approvedOrigin);
    const url = new URL(destination);
    if (origin.protocol !== 'https:' || origin.origin !== approvedOrigin || url.href !== origin.origin + path ||
        url.username || url.password || url.search || url.hash) return null;
    const lines = ['BEGIN:VCARD', 'VERSION:3.0', 'FN:' + escapeCardValue(fields.displayName),
      'N:;' + escapeCardValue(fields.displayName) + ';;;', 'URL:' + url.href, 'END:VCARD'];
    const encoder = new TextEncoder();
    const fold = (line: string) => {
      let result = '', width = 0;
      for (const char of line) {
        const size = encoder.encode(char).length;
        if (width + size > 75) { result += '\r\n '; width = 1; }
        result += char; width += size;
      }
      return result;
    };
    return lines.map(fold).join('\r\n') + '\r\n';
  } catch { return null; }
}
