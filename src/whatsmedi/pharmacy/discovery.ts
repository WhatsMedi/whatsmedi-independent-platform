export type PharmacyDiscoveryCandidate = {
  providerId: string
  accountId: string
  name: string
  verified: boolean
  active: boolean
  serviceActive: boolean
  locality: string
  pickup: boolean
  delivery: boolean
  serviceable: boolean
  preferred?: boolean
  previouslyUsed?: boolean
}

export type PharmacyMatchReason = 'serves your locality' | 'supports pickup' | 'supports delivery' | 'previously used' | 'preferred Pharmacy' | 'currently eligible'

export function eligiblePharmacies(candidates: PharmacyDiscoveryCandidate[], accountId: string): PharmacyDiscoveryCandidate[] {
  return candidates.filter((candidate) => candidate.accountId === accountId && candidate.active && candidate.verified && candidate.serviceActive && candidate.serviceable)
}

export function explainPharmacyMatch(candidate: PharmacyDiscoveryCandidate): PharmacyMatchReason[] {
  const reasons: PharmacyMatchReason[] = ['serves your locality']
  if (candidate.pickup) reasons.push('supports pickup')
  if (candidate.delivery) reasons.push('supports delivery')
  if (candidate.previouslyUsed) reasons.push('previously used')
  if (candidate.preferred) reasons.push('preferred Pharmacy')
  reasons.push('currently eligible')
  return reasons
}

export function smartMatch(candidates: PharmacyDiscoveryCandidate[], accountId: string): Array<PharmacyDiscoveryCandidate & { reasons: PharmacyMatchReason[] }> {
  return eligiblePharmacies(candidates, accountId)
    .map((candidate) => ({ ...candidate, reasons: explainPharmacyMatch(candidate) }))
    .sort((a, b) => Number(Boolean(b.preferred)) - Number(Boolean(a.preferred)) || Number(Boolean(b.previouslyUsed)) - Number(Boolean(a.previouslyUsed)) || a.name.localeCompare(b.name))
}

export type SavedPharmacyRelationship = { accountId: string; personId: string; providerId: string; preferred: boolean; source: 'seeker_explicit'; lastRequestId?: string; lastCompletedRequestId?: string }

export function canManageSavedPharmacy(actorAccountId: string, relationship: SavedPharmacyRelationship): boolean {
  return actorAccountId === relationship.accountId
}
