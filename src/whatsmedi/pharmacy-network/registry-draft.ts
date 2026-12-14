/**
 * Offline pharmacy draft validation. No persistence, authorization, public
 * registration, credential verification or publication is implemented here.
 * Caller must supply identity allocated by the trusted persistence layer.
 */
export interface PharmacyDraft {
  legalName: string;
  category: 'retail' | 'hospital_attached';
  premisesAddress: string;
  district: string;
  pinCode: string;
  jurisdiction: 'IN-UP';
}
const allowed = new Set(['legalName', 'category', 'premisesAddress', 'district', 'pinCode', 'jurisdiction']);
function field(value: unknown, name: string, max: number): string {
  if (typeof value !== 'string' || !value.trim() || value.length > max ||
      /[\u0000-\u001f\u007f]/.test(value))
    throw new Error('Invalid ' + name);
  return value.trim();
}
export function parsePharmacyDraft(input: unknown): PharmacyDraft {
  if (!input || typeof input !== 'object' || Array.isArray(input))
    throw new Error('Invalid pharmacy draft');
  const data = input as Record<string, unknown>;
  if (Object.keys(data).some(key => !allowed.has(key))) throw new Error('Unknown field');
  const category = data.category;
  if (category !== 'retail' && category !== 'hospital_attached')
    throw new Error('Invalid category');
  if (data.jurisdiction !== 'IN-UP') throw new Error('Outside pilot scope');
  const pinCode = field(data.pinCode, 'pinCode', 6);
  if (!/^[1-9][0-9]{5}$/.test(pinCode)) throw new Error('Invalid pinCode');
  return {
    legalName: field(data.legalName, 'legalName', 200),
    category,
    premisesAddress: field(data.premisesAddress, 'premisesAddress', 500),
    district: field(data.district, 'district', 100),
    pinCode,
    jurisdiction: 'IN-UP',
  };
}
/** Only a server-allocated draft UUID is suitable here, not an account/provider ID.
 * URL is a reserved identifier, not an active public route.
 */
export function draftSlug(draftId: string): string {
  if (typeof draftId !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(draftId))
    throw new Error('Invalid draft identity');
  return 'ph-' + draftId.toLowerCase().replace(/-/g, '');
}
