import type { Pharmacy } from '../pharmacy/types';

/** Synthetic-only print preparation, not a production QR issuance service.
 * Reuses existing qrId, slug and partnerId. No new identity or live URL.
 * Do not pass real pharmacy records until a server authorization boundary exists.
 */
type Identity = Pick<Pharmacy, 'accountId' | 'providerId' | 'qrId' | 'slug' | 'partnerId'>;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function prepareSyntheticCounterPoster(identity: Identity, context: { accountId: string; providerId: string; synthetic: true }) {
  if (context.synthetic !== true) throw new Error('SYNTHETIC_ONLY');
  if (!identity.accountId || !identity.providerId || identity.accountId !== context.accountId || identity.providerId !== context.providerId) throw new Error('TENANT_MISMATCH');
  if (!uuid.test(identity.qrId) || !/^WM-PH-[A-Z]{3}-[0-9]{6}$/.test(identity.partnerId) || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(identity.slug) || identity.slug.length > 80) throw new Error('INVALID_IDENTITY');
  // Reserved .invalid destinations deliberately cannot resolve in production.
  return {
    existingQrId: identity.qrId,
    partnerId: identity.partnerId,
    disclosure: { purpose: 'pharmacy_disclosures', payload: 'https://pharmacy.example.invalid/p/' + identity.slug },
    seeker: { purpose: 'optional_seeker_assistance', payload: 'https://ask.example.invalid/' },
    displayStatus: 'DRAFT_NOT_FOR_DISPLAY',
    publicationAuthorized: false as const,
    requiresSeparatePublicationApproval: true as const,
  } as const;
}
