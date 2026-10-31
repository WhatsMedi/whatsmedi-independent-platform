import type { Pharmacy } from './types';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Identity construction only. Provisioning, verification, and the private
 * profile gate stay in the universal Provider Activation Engine.
 */
export function pharmacyIdentity(
  input: Pick<Pharmacy, 'id' | 'accountId' | 'providerId'> & {
    localityCode: string;
    sequence: number;
    slug: string;
    qrId: string;
    privatePartnerOrigin: string;
  }
): Pharmacy {
  if (![input.id, input.accountId, input.providerId, input.qrId].every((value) => uuid.test(value)))
    throw new Error('UUID identities required');
  if (!/^[A-Z]{3}$/.test(input.localityCode) || !Number.isSafeInteger(input.sequence) || input.sequence < 1 || input.sequence > 999999)
    throw new Error('Invalid Partner ID allocation');
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(input.slug) || input.slug.length > 80)
    throw new Error('Invalid pharmacy slug');

  let origin: URL;
  try {
    origin = new URL(input.privatePartnerOrigin);
  } catch {
    throw new Error('Trusted private partner origin required');
  }
  const localhost = ['localhost', '127.0.0.1'].includes(origin.hostname);
  if (origin.protocol !== 'https:' && !(origin.protocol === 'http:' && localhost))
    throw new Error('Trusted private partner origin required');

  return {
    id: input.id,
    accountId: input.accountId,
    providerId: input.providerId,
    partnerId: `WM-PH-${input.localityCode}-${String(input.sequence).padStart(6, '0')}`,
    slug: input.slug,
    // This is an authenticated workspace entry, never a public storefront.
    url: new URL('/pharmacy/partner', origin).href,
    qrId: input.qrId,
    verification: 'DRAFT',
  };
}
