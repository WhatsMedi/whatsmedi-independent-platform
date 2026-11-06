import type { PharmacyDiscoveryCandidate } from './discovery'

export type RelationshipState = 'SAVED' | 'PREFERRED' | 'REMOVED'
export type SeekerPharmacyRelationship = { id: string; accountId: string; personId: string; providerId: string; preferred: boolean; state: RelationshipState; source: 'DISCOVERY' | 'MARKETPLACE' | 'SMART_MATCH' | 'COMPLETED_REQUEST' | 'MANUAL'; lastRequestId?: string | null; lastCompletedRequestId?: string | null; updatedAt: string }

export function savePharmacy(existing: SeekerPharmacyRelationship[], candidate: PharmacyDiscoveryCandidate, accountId: string, personId: string, now = new Date().toISOString()): SeekerPharmacyRelationship[] {
  if (candidate.accountId !== accountId || !candidate.active || !candidate.verified || !candidate.serviceActive || !candidate.serviceable) throw new Error('pharmacy_ineligible')
  const found = existing.find((item) => item.accountId === accountId && item.personId === personId && item.providerId === candidate.providerId && item.state !== 'REMOVED')
  if (found) return existing
  return [...existing, { id: `${accountId}:${personId}:${candidate.providerId}`, accountId, personId, providerId: candidate.providerId, preferred: false, state: 'SAVED', source: 'DISCOVERY', updatedAt: now }]
}

export function setPreferred(existing: SeekerPharmacyRelationship[], id: string, accountId: string, now = new Date().toISOString()): SeekerPharmacyRelationship[] {
  const target = existing.find((item) => item.id === id && item.accountId === accountId && item.state !== 'REMOVED')
  if (!target) throw new Error('relationship_denied')
  return existing.map((item) => item.accountId === accountId && item.personId === target.personId ? { ...item, preferred: item.id === id, state: item.id === id ? 'PREFERRED' : item.state === 'PREFERRED' ? 'SAVED' : item.state, updatedAt: now } : item)
}

export function removeSaved(existing: SeekerPharmacyRelationship[], id: string, accountId: string, now = new Date().toISOString()): SeekerPharmacyRelationship[] {
  const target = existing.find((item) => item.id === id && item.accountId === accountId)
  if (!target) throw new Error('relationship_denied')
  return existing.map((item) => item.id === id ? { ...item, preferred: false, state: 'REMOVED', updatedAt: now } : item)
}

export function canStartTransaction(relationship: SeekerPharmacyRelationship, candidate: PharmacyDiscoveryCandidate): boolean {
  return relationship.state !== 'REMOVED' && relationship.accountId === candidate.accountId && candidate.active && candidate.verified && candidate.serviceActive && candidate.serviceable
}
