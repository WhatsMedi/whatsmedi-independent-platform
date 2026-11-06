import { describe, expect, it } from 'vitest'
import { distributeInvitations, recordAvailability } from './provider-invitations'

describe('bounded provider Pharmacy invitations', () => {
  it('deduplicates and caps invitations after eligibility recheck', () => {
    const rows = distributeInvitations('request-1', ['a', 'a', 'b', 'c', 'd'], 'invite', (providerId) => providerId !== 'c')
    expect(rows.map((row) => row.providerId)).toEqual(['a', 'b', 'd'])
    expect(new Set(rows.map((row) => row.id)).size).toBe(rows.length)
  })
  it('records explicit partial availability, never implicit availability', () => {
    const invitation = distributeInvitations('request-1', ['a'], 'invite', () => true)[0]
    expect(recordAvailability(invitation, 'PARTIALLY_AVAILABLE')).toMatchObject({ state: 'RESPONDED', availability: 'PARTIALLY_AVAILABLE' })
  })
  it('prevents responses after terminal decline', () => {
    const invitation = distributeInvitations('request-1', ['a'], 'invite', () => true)[0]
    const declined = recordAvailability(invitation, 'DECLINED')
    expect(() => recordAvailability(declined, 'FULLY_AVAILABLE')).toThrow('invitation_transition_denied')
  })
})
