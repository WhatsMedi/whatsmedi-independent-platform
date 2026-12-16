import { parsePharmacyDraft, type PharmacyDraft } from './registry-draft';

export type DraftStockRow = { medicine: string; availability: 'in_stock' | 'out_of_stock' };
export type SavedDisclosureReceipt = { id: string; version: number; disclosure: PharmacyDraft; stock: DraftStockRow[]; observedAt: string; publicationAuthorized: false };

/** Read only the server-confirmed private draft. No public identity or approval is inferred. */
export function parseSavedDisclosureReceipt(value: unknown): SavedDisclosureReceipt {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('Invalid response');
  const r = value as Record<string, unknown>;
  if (typeof r.id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(r.id) ||
      typeof r.version !== 'number' || !Number.isSafeInteger(r.version) || r.version < 1 ||
      r.publicationAuthorized !== false || typeof r.observedAt !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(r.observedAt) ||
      !Number.isFinite(Date.parse(r.observedAt)) || new Date(r.observedAt).toISOString() !== r.observedAt ||
      !Array.isArray(r.stock) || r.stock.length > 10000) throw Error('Invalid response');
  const disclosure = parsePharmacyDraft(r.disclosure);
  if (disclosure.category !== 'retail') throw Error('Invalid response');
  const seenNames = new Set<string>();
  const stock: DraftStockRow[] = r.stock.map((row: unknown) => {
    if (!row || typeof row !== 'object' || Array.isArray(row)) throw Error('Invalid stock response');
    const item = row as Record<string, unknown>;
    if (typeof item.medicine !== 'string' || !item.medicine.trim() || item.medicine.length > 200 || /[\u0000-\u001f\u007f]/.test(item.medicine) ||
        (item.availability !== 'in_stock' && item.availability !== 'out_of_stock') ||
        Object.keys(item).some(k => k !== 'medicine' && k !== 'availability')) throw Error('Invalid stock response');
    // Match import-time duplicate validation at the persisted read boundary.
    const key = item.medicine.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
    if (seenNames.has(key)) throw Error('Invalid stock response');
    seenNames.add(key);
    return { medicine: item.medicine, availability: item.availability };
  });
  return { id: r.id, version: r.version, disclosure, stock, observedAt: r.observedAt, publicationAuthorized: false };
}
export function filterSavedStock(stock: readonly DraftStockRow[], query: string, availability: 'all' | DraftStockRow['availability']) {
  const term = query.trim().toLocaleLowerCase();
  return stock.filter(row => (availability === 'all' || row.availability === availability) && row.medicine.toLocaleLowerCase().includes(term));
}
export function draftReadiness(receipt: SavedDisclosureReceipt, now: Date) {
  const age = now.getTime() - Date.parse(receipt.observedAt);
  const fresh = Number.isFinite(age) && age >= 0 && age < 7 * 24 * 60 * 60 * 1000;
  return {
    profile: 'draft_saved' as const, stock: fresh && receipt.stock.length > 0 ? 'draft_saved' as const : 'review_required' as const,
    licence: 'not_verified' as const, pharmacist: 'not_verified' as const, photo: 'not_authorized' as const,
    circulars: 'not_verified' as const, website: 'not_published' as const, qr: 'not_issued' as const,
    publicationAuthorized: false as const,
  };
}
