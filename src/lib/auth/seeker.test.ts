import { beforeEach, describe, expect, it, vi } from 'vitest'
import { requireAuthenticatedSeeker } from './seeker'
const state = vi.hoisted(() => ({ binding: [] as unknown[], person: null as unknown, consent: [] as unknown[], error: null as unknown, calls: [] as unknown[][] }))
vi.mock('./account', () => ({ getCurrentAccount: async () => ({accountId:'account',userId:'user'}), ForbiddenError: class extends Error {} }))
vi.mock('@/lib/flows/admin-client', () => ({ supabaseAdmin: () => ({ from(table:string) {
  const value = () => ({data:table === 'whatsmedi_seeker_person_bindings' ? state.binding : table === 'whatsmedi_person_accounts' ? state.person : state.consent,error:state.error})
  const query = {
    select() { return query }, eq(column:string,v:string) { state.calls.push([table,column,v]); return query },
    in() { return query }, limit() { return query }, maybeSingle() { return Promise.resolve(value()) },
    then(resolve:(v:unknown)=>unknown) { return Promise.resolve(resolve(value())) },
  }; return query
} }) }))
beforeEach(() => {state.binding=[{account_id:'account',person_id:'person'}];state.person={person_id:'person'};state.consent=[{granted_at:'2026-01-01T00:00:00Z',expires_at:null}];state.error=null;state.calls=[]})
describe('authenticated personal continuity authority', () => {
  it('requires account-scoped self binding, active person and current consent', async () => {
    expect(await requireAuthenticatedSeeker()).toEqual({authUserId:'user',accountId:'account',personId:'person'})
    expect(state.calls).toContainEqual(['whatsmedi_seeker_person_bindings','account_id','account'])
    expect(state.calls).toContainEqual(['whatsmedi_person_authorizations','purpose','care_coordination'])
  })
  it('denies a missing or ambiguous binding', async () => {
    state.binding=[];await expect(requireAuthenticatedSeeker()).rejects.toThrow('binding required')
    state.binding=[{person_id:'a'},{person_id:'b'}];await expect(requireAuthenticatedSeeker()).rejects.toThrow('binding required')
  })
  it('denies an inactive person', async () => {state.person=null;await expect(requireAuthenticatedSeeker()).rejects.toThrow('personal record required')})
  it('denies revoked, expired or future consent', async () => {
    for (const consent of [[],[{granted_at:'2026-01-01T00:00:00Z',expires_at:'2026-01-02T00:00:00Z'}],[{granted_at:'2099-01-01T00:00:00Z',expires_at:null}]]) {
      state.consent=consent;await expect(requireAuthenticatedSeeker()).rejects.toThrow('consent required')
    }
  })
  it('does not misreport a database outage as missing onboarding', async () => {state.error={code:'outage'};await expect(requireAuthenticatedSeeker()).rejects.toThrow('lookup unavailable')})
})
