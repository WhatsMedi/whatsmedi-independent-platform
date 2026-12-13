/** Offline decision helpers. Inputs must be server-verified, not browser claims.
 * Not an auth boundary, persistent referral registry, payable ledger or payout service.
 */
const id = v => typeof v === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(v);
export function assessReferral({ partner, pharmacy, ownerAccepted, existing }) {
  if (!id(partner?.id) || !id(pharmacy?.id) || partner?.approved !== true || pharmacy?.jurisdiction !== 'IN-UP' || ownerAccepted !== true) return { status: 'DENIED' };
  if (!id(partner.accountId) || !id(pharmacy.accountId) || partner.accountId === pharmacy.accountId) return { status: 'DENIED' };
  if (existing != null) {
    if (existing.pharmacyId !== pharmacy.id || !id(existing.partnerId)) return { status: 'DENIED' };
    return { status: existing.partnerId === partner.id ? 'ALREADY_ATTRIBUTED' : 'ATTRIBUTION_CONFLICT' };
  }
  return { status: 'CANDIDATE', pharmacyId: pharmacy.id, partnerId: partner.id, payoutAuthorized: false };
}
const proposal = Object.freeze({ assisted_onboarding: 3000, first_year_subscription: 2500, renewal: 1000 });
/** Illustrative paise calculation; no payment entitlement. Net receipts must be
 * reconciled after taxes, refunds and discounts; avoid duplicate receipt accruals.
 */
export function estimateCommission({ kind, netCollectedPaise, attributionConfirmed, activationVerified, receiptReconciled }) {
  if (!Object.hasOwn(proposal, kind) || attributionConfirmed !== true || activationVerified !== true || receiptReconciled !== true || !Number.isSafeInteger(netCollectedPaise) || netCollectedPaise <= 0) return { estimatedPaise: 0, payoutAuthorized: false };
  return { estimatedPaise: Number(BigInt(netCollectedPaise) * BigInt(proposal[kind]) / 10000n), payoutAuthorized: false };
}
