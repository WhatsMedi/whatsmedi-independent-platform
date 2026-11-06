import type { AvailabilityOutcome, ProviderInvitation } from './provider-invitations'

export function canProviderRespond(invitation: ProviderInvitation, actorProviderId: string, outcome: AvailabilityOutcome): boolean {
  if (invitation.providerId !== actorProviderId) return false
  if (!['INVITED', 'VIEWED'].includes(invitation.state)) return false
  return ['FULLY_AVAILABLE', 'PARTIALLY_AVAILABLE', 'UNAVAILABLE', 'CLARIFICATION_REQUIRED', 'DECLINED'].includes(outcome)
}

export function canProviderQuote(invitation: ProviderInvitation, actorProviderId: string): boolean {
  return invitation.providerId === actorProviderId && invitation.state === 'RESPONDED' && ['FULLY_AVAILABLE', 'PARTIALLY_AVAILABLE'].includes(invitation.availability ?? '')
}
