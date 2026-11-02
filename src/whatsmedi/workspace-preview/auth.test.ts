import { describe, expect, it } from 'vitest'
import { workspaceActorOwnsSession } from './auth'

describe('private workspace identity bridge', () => {
  const actor = { userId: 'user-a', tenantId: 'account-a', consentReference: 'account-a:person-a:clinical_conversation' }

  it('binds the opaque continuation handle to the Supabase user and account', () => {
    expect(workspaceActorOwnsSession(actor, { tenantId: 'account-a', subjectId: 'user-a' })).toBe(true)
    expect(workspaceActorOwnsSession(actor, { tenantId: 'account-b', subjectId: 'user-a' })).toBe(false)
    expect(workspaceActorOwnsSession(actor, { tenantId: 'account-a', subjectId: 'user-b' })).toBe(false)
    expect(workspaceActorOwnsSession(actor, null)).toBe(false)
  })
})
