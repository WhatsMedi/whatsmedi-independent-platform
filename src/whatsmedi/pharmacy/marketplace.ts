import type { PharmacyDiscoveryCandidate } from './discovery'
import { eligiblePharmacies } from './discovery'

export type PharmacyRequestHandoff = { providerId: string; accountId: string; locality: string; source: 'FIND' | 'MARKETPLACE' | 'SMART_MATCH' | 'MY_PHARMACY' }

export function choosePharmacyForRequest(candidates: PharmacyDiscoveryCandidate[], providerId: string, accountId: string, source: PharmacyRequestHandoff['source']): PharmacyRequestHandoff {
  const candidate = eligiblePharmacies(candidates, accountId).find((item) => item.providerId === providerId)
  if (!candidate) throw new Error('pharmacy_selection_denied')
  return { providerId: candidate.providerId, accountId: candidate.accountId, locality: candidate.locality, source }
}

export function requestFirstAvailabilityLabel(): 'availability_pending_pharmacy_confirmation' {
  return 'availability_pending_pharmacy_confirmation'
}
