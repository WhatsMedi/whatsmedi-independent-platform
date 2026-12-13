/**
 * WPN Sprint 02: offline publication policy, not an authorization boundary.
 * Evidence must come from trusted server-side records, never a request body.
 * No API route, persistence, public publishing or commerce is enabled here.
 */
export type EvidenceStatus = 'pending' | 'approved' | 'rejected';
export interface PublicationEvidence {
  accountId: string;
  providerId: string;
  snapshotId: string;
  jurisdiction: string;
  circulars: EvidenceStatus;
  hostedUrl: EvidenceStatus;
  credentialReview: EvidenceStatus;
  disclosureReview: EvidenceStatus;
  publicationConsent: EvidenceStatus;
  reviewedSnapshotId: string;
  consentedSnapshotId: string;
  stockAsOf: string;
  maxStockAgeHours: number;
}
export interface PublicationContext {
  accountId: string;
  providerId: string;
  now: string;
  productionPublishingEnabled: boolean;
}
export type PublicationDecision = { allowed: boolean; blockers: string[] };
export function assessPublication(
  e: PublicationEvidence, ctx: PublicationContext
): PublicationDecision {
  const blockers: string[] = [];
  if (ctx.productionPublishingEnabled !== true) blockers.push('PUBLISHING_DISABLED');
  if (!ctx.accountId || !ctx.providerId || e.accountId !== ctx.accountId ||
      e.providerId !== ctx.providerId) blockers.push('TENANT_MISMATCH');
  if (e.jurisdiction !== 'IN-UP') blockers.push('OUTSIDE_SCOPE');
  if (!e.snapshotId || e.reviewedSnapshotId !== e.snapshotId ||
      e.consentedSnapshotId !== e.snapshotId) blockers.push('SNAPSHOT_MISMATCH');
  const required = [
    ['CIRCULARS_UNAPPROVED', e.circulars],
    ['HOSTED_URL_UNAPPROVED', e.hostedUrl],
    ['CREDENTIALS_UNAPPROVED', e.credentialReview],
    ['DISCLOSURES_UNAPPROVED', e.disclosureReview],
    ['CONSENT_UNAPPROVED', e.publicationConsent],
  ] as const;
  for (const [code, status] of required) if (status !== 'approved') blockers.push(code);
  const now = Date.parse(ctx.now), asOf = Date.parse(e.stockAsOf);
  if (!Number.isFinite(now) || !Number.isFinite(asOf) || asOf > now ||
      !Number.isFinite(e.maxStockAgeHours) || e.maxStockAgeHours <= 0 ||
      e.maxStockAgeHours > 168 || // Provisional weekly pilot ceiling, not legal certification.
      now - asOf >= e.maxStockAgeHours * 3600000) blockers.push('STOCK_STALE_OR_INVALID');
  return { allowed: blockers.length === 0, blockers };
}
/** Intentionally exhaustive deny-list by default: only named informational operations allowed.
 * This is a domain helper, not a substitute for server authorization or legal review.
 */
export function isTechnologyOperation(operation: string): boolean {
  return ['register_draft', 'review_credentials', 'import_stock_draft',
    'review_disclosures', 'generate_qr_draft', 'export_own_data'].includes(operation);
}
