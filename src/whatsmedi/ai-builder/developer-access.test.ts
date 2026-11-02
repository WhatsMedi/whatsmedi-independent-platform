import { describe, expect, it } from 'vitest'
import { isApprovedDeveloperAccount } from './developer-access'

describe('developer builder authorization boundary', () => {
  it('requires an allowlisted account and owner/admin membership', () => {
    expect(isApprovedDeveloperAccount('acct-a', 'admin', 'acct-a')).toBe(true)
    expect(isApprovedDeveloperAccount('acct-a', 'agent', 'acct-a')).toBe(false)
    expect(isApprovedDeveloperAccount('acct-b', 'owner', 'acct-a')).toBe(false)
  })
})
