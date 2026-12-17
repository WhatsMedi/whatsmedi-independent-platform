import type { Pharmacy } from '../pharmacy/types';
import type { PharmacyDraft } from './registry-draft';
import { parsePharmacyDraft } from './registry-draft';

/**
 * Private, offline disclosure website template. Reuses the canonical pharmacy
 * slug; never allocates a pharmacy ID, generates a public route or publishes.
 * A trusted server must authorize the actor before loading a real draft.
 * For this iteration render synthetic fixtures only.
 */
export interface WebsiteDraft {
  accountId: string;
  providerId: string;
  profile: PharmacyDraft;
  licences: readonly { number: string; holder: string }[];
  pharmacist: { name: string; registration: string } | null;
  stock: readonly { medicine: string; availability: 'in_stock' | 'out_of_stock' | 'unknown' }[];
  stockAsOf: string | null;
}
type CanonicalIdentity = Pick<Pharmacy, 'accountId' | 'providerId' | 'slug'>;
const escape = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const text = (value: unknown, max = 200): string => {
  if (typeof value !== 'string' || !value.trim() || value.length > max || /[\u0000-\u001f\u007f]/.test(value)) throw new Error('INVALID_DISCLOSURE');
  return value.trim();
};
const availabilityLabels = { in_stock: 'In stock / उपलब्ध', out_of_stock: 'Out of stock / अनुपलब्ध', unknown: 'Not confirmed / अपुष्ट' };
export function createWebsitePreview(identity: CanonicalIdentity, draft: WebsiteDraft) {
  if (!identity.accountId || !identity.providerId || identity.accountId !== draft.accountId || identity.providerId !== draft.providerId) throw new Error('TENANT_MISMATCH');
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(identity.slug) || identity.slug.length > 80) throw new Error('INVALID_CANONICAL_SLUG');
  const profile = parsePharmacyDraft(draft.profile);
  if (!Array.isArray(draft.licences) || draft.licences.length > 20 || !Array.isArray(draft.stock) || draft.stock.length > 10000) throw new Error('INVALID_DISCLOSURE');
  const licences = draft.licences.map(row => ({number: text(row.number), holder: text(row.holder)}));
  const pharmacist = draft.pharmacist === null ? null : { name: text(draft.pharmacist.name), registration: text(draft.pharmacist.registration) };
  const stock = draft.stock.map(row => {
    const availability: unknown = row.availability;
    if (availability !== 'in_stock' && availability !== 'out_of_stock' && availability !== 'unknown') throw new Error('INVALID_AVAILABILITY');
    return { medicine: text(row.medicine), availability: availabilityLabels[availability] };
  });
  const stockAsOf = draft.stockAsOf === null ? null : text(draft.stockAsOf, 40);
  // These are preview data, not approved public facts or live availability.
  const proposedPath = '/p/' + identity.slug;
  const e = escape;
  const html = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>' + e(profile.legalName) + ' — Draft preview</title></head><body><main>' +
    '<p>PRIVATE DRAFT • NOT PUBLISHED / अप्रकाशित प्रारूप</p><h1>' + e(profile.legalName) + '</h1>' +
    '<h2>Licensed premises / लाइसेंस प्राप्त परिसर</h2><p>' + e(profile.premisesAddress) + ', ' + e(profile.district) + ' ' + e(profile.pinCode) + '</p>' +
    '<h2>Drug licence / औषधि लाइसेंस</h2><ul>' + licences.map(row => '<li>' + e(row.number) + ' — ' + e(row.holder) + '</li>').join('') + '</ul>' +
    '<h2>Registered pharmacist / पंजीकृत फार्मासिस्ट</h2><p>' + (pharmacist ? e(pharmacist.name) + ' — ' + e(pharmacist.registration) : 'Pending review / समीक्षा लंबित') + '</p><p>Photograph withheld pending separate authorization.</p>' +
    '<h2>Medicine stock disclosure draft / दवा स्टॉक का प्रारूप</h2><p>Reported observation: ' + e(stockAsOf ?? 'Not provided') + '. Not live inventory.</p><table><thead><tr><th>Medicine</th><th>Reported status</th></tr></thead><tbody>' +
    stock.map(row => '<tr><td>' + e(row.medicine) + '</td><td>' + e(row.availability) + '</td></tr>').join('') + '</tbody></table>' +
    (profile.category === 'hospital_attached' ? '<h2>Hospital price disclosures / अस्पताल मूल्य विवरण</h2><p>Separate reviewed price ledger required.</p>' : '') +
    '<footer>Technology-only disclosure preview. No medicine sales, orders or payments. No compliance certification.</footer></main></body></html>';
  return { proposedPath, html, publicationAuthorized: false as const, previewOnly: true as const };
}
