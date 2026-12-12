import type { EvidenceStatus } from './publication-policy';

/** Provisional UP pilot checklist, NOT a verified transcription of FSDA circulars.
 * Pure private assessment; never accept review flags from client input.
 * Does not grant publication, verify legal compliance or authorize any actor.
 */
export const PROVISIONAL_RULE_VERSION = 'IN-UP-draft-2026-12-13';
export type ReadinessStatus = 'missing' | 'pending_review' | 'reviewed' | 'stale' | 'blocked';
export type ReadinessItem = { id: string; status: ReadinessStatus; nextAction: string };
export interface ReadinessEvidence {
  accountId: string;
  providerId: string;
  jurisdiction: string;
  category: 'retail' | 'hospital_attached';
  identity: EvidenceStatus;
  licence: EvidenceStatus;
  premises: EvidenceStatus;
  pharmacist: EvidenceStatus;
  pharmacistPhoto: EvidenceStatus;
  photoPublicationAuthority: EvidenceStatus;
  stockReview: EvidenceStatus;
  stockAsOf: string | null;
  hospitalPriceReview: EvidenceStatus;
  websiteReview: EvidenceStatus;
  counterQrReview: EvidenceStatus;
}
export interface ReadinessContext {
  accountId: string;
  providerId: string;
  now: string;
}
function item(id: string, evidence: EvidenceStatus, nextAction: string): ReadinessItem {
  return { id, status: evidence === 'approved' ? 'reviewed' : evidence === 'rejected' ? 'blocked' : 'pending_review', nextAction: evidence === 'approved' ? 'Maintain current evidence' : nextAction };
}
function timestamp(value: unknown): number {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(value)) return NaN;
  return Date.parse(value);
}
export function assessReadiness(e: ReadinessEvidence, ctx: ReadinessContext) {
  if (!ctx.accountId || !ctx.providerId || e.accountId !== ctx.accountId || e.providerId !== ctx.providerId)
    throw new Error('TENANT_MISMATCH');
  if (e.jurisdiction !== 'IN-UP' || !['retail','hospital_attached'].includes(e.category))
    throw new Error('OUTSIDE_PILOT_SCOPE');
  const rows = [
    item('identity', e.identity, 'Confirm existing pharmacy identity'),
    item('licence', e.licence, 'Submit licence and licence-holder details for independent review'),
    item('premises', e.premises, 'Confirm licensed premises address'),
    item('pharmacist', e.pharmacist, 'Submit registered pharmacist details for independent review'),
    item('pharmacist_photo', e.pharmacistPhoto, 'Review pharmacist photograph privately'),
    item('photo_authority', e.photoPublicationAuthority, 'Confirm lawful publication authority'),
  ];
  const now = timestamp(ctx.now);
  if (!Number.isFinite(now)) throw new Error('INVALID_CLOCK');
  const asOf = timestamp(e.stockAsOf);
  const stock = item('stock', e.stockReview, 'Submit and review actual stock snapshot');
  // Seven days is a provisional operational interval; final rule requires legal approval.
  if (!e.stockAsOf) { stock.status = 'missing'; stock.nextAction = 'Submit actual stock snapshot'; }
  else if (!Number.isFinite(asOf) || asOf > now) { stock.status = 'blocked'; stock.nextAction = 'Correct stock observation timestamp'; }
  else if (now - asOf >= 7 * 86400000 && stock.status !== 'blocked') { stock.status = 'stale'; stock.nextAction = 'Review and confirm a new actual stock snapshot'; }
  rows.push(stock);
  if (e.category === 'hospital_attached') rows.push(item('hospital_prices', e.hospitalPriceReview, 'Review applicable hospital price disclosures'));
  rows.push(item('website', e.websiteReview, 'Review proposed public disclosure website'));
  rows.push(item('counter_qr', e.counterQrReview, 'Verify QR points to approved disclosure page'));
  const reviewed = rows.filter(row => row.status === 'reviewed').length;
  return {
    ruleVersion: PROVISIONAL_RULE_VERSION,
    regulatoryRulesVerified: false as const,
    publicationAuthorized: false as const,
    reviewed, total: rows.length,
    checklistProgressPercent: Math.floor(100 * reviewed / rows.length),
    items: rows,
    nextAction: rows.find(row => row.status !== 'reviewed')?.nextAction ?? 'Obtain verified regulatory rules and separate publication approval',
  };
}
