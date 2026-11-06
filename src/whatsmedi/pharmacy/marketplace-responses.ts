import type { PharmacyDiscoveryCandidate } from './discovery'
import { eligiblePharmacies } from './discovery'

export type PharmacyAvailability = 'FULLY_AVAILABLE' | 'PARTIALLY_AVAILABLE' | 'UNAVAILABLE' | 'CLARIFICATION_REQUIRED' | 'DECLINED' | 'TIMED_OUT'
export type PharmacyInvitation = { requestId: string; providerId: string; state: 'INVITED' | 'VIEWED' | 'RESPONDED' | 'DECLINED' | 'TIMED_OUT' | 'INELIGIBLE_BEFORE_SEND' | 'CANCELLED'; sentAt: string; deadline: string }
export type PharmacyQuoteOption = { providerId: string; pharmacyName: string; availability: PharmacyAvailability; totalMinor?: number; currency?: string; quoteReference?: string; version?: number; expiresAt?: string; reasons: string[]; selected?: boolean }

export function createBoundedInvitations(requestId: string, candidates: PharmacyDiscoveryCandidate[], accountId: string, limit = 3, now = new Date(), deadlineMs = 24 * 60 * 60 * 1000): PharmacyInvitation[] {
  if (limit < 1 || limit > 3) throw new Error('invitation_limit_invalid')
  const unique = new Set<string>()
  return eligiblePharmacies(candidates, accountId).filter((candidate) => !unique.has(candidate.providerId) && unique.add(candidate.providerId)).slice(0, limit).map((candidate) => ({ requestId, providerId: candidate.providerId, state: 'INVITED' as const, sentAt: now.toISOString(), deadline: new Date(now.getTime() + deadlineMs).toISOString() }))
}

export function compareQuotes(options: PharmacyQuoteOption[], now = new Date()): PharmacyQuoteOption[] {
  return options.filter((option) => option.availability !== 'DECLINED').map((option) => ({ ...option, reasons: [...option.reasons, ...(option.expiresAt && new Date(option.expiresAt) > now ? ['quote currently valid'] : [])] }))
}
