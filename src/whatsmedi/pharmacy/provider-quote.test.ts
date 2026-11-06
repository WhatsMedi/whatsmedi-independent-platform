import { describe, expect, it } from 'vitest'
import { canProviderQuote, canProviderRespond } from './provider-quote'
import { recordAvailability, distributeInvitations } from './provider-invitations'

describe('provider-scoped Marketplace response and quote contract', () => {
  it('allows only the owning provider to respond', () => {
    const invitation = distributeInvitations('r', ['p'], 'k', () => true)[0]
    expect(canProviderRespond(invitation, 'p', 'PARTIALLY_AVAILABLE')).toBe(true)
    expect(canProviderRespond(invitation, 'other', 'FULLY_AVAILABLE')).toBe(false)
  })
  it('allows quotes only after explicit available response', () => {
    const invitation = recordAvailability(distributeInvitations('r', ['p'], 'k', () => true)[0], 'FULLY_AVAILABLE')
    expect(canProviderQuote(invitation, 'p')).toBe(true)
    expect(canProviderQuote({ ...invitation, availability: 'DECLINED' }, 'p')).toBe(false)
  })
})
