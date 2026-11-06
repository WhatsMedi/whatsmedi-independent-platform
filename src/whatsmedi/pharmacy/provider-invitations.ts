export type ProviderInvitationState = 'INVITED' | 'VIEWED' | 'RESPONDED' | 'DECLINED' | 'TIMED_OUT' | 'INELIGIBLE_BEFORE_SEND' | 'CANCELLED'
export type AvailabilityOutcome = 'FULLY_AVAILABLE' | 'PARTIALLY_AVAILABLE' | 'UNAVAILABLE' | 'CLARIFICATION_REQUIRED' | 'DECLINED' | 'TIMED_OUT'
export type ProviderInvitation = { id: string; requestId: string; providerId: string; state: ProviderInvitationState; idempotencyKey: string; availability?: AvailabilityOutcome }

export function distributeInvitations(requestId: string, providerIds: string[], idempotencyPrefix: string, eligible: (providerId: string) => boolean, limit = 3): ProviderInvitation[] {
  if (limit < 1 || limit > 3) throw new Error('invitation_limit_invalid')
  const unique = [...new Set(providerIds)].filter(eligible).slice(0, limit)
  return unique.map((providerId) => ({ id: `${requestId}:${providerId}`, requestId, providerId, state: 'INVITED', idempotencyKey: `${idempotencyPrefix}:${requestId}:${providerId}` }))
}

export function recordAvailability(invitation: ProviderInvitation, outcome: AvailabilityOutcome): ProviderInvitation {
  if (invitation.state !== 'INVITED' && invitation.state !== 'VIEWED') throw new Error('invitation_transition_denied')
  return { ...invitation, state: outcome === 'DECLINED' ? 'DECLINED' : outcome === 'TIMED_OUT' ? 'TIMED_OUT' : 'RESPONDED', availability: outcome }
}
