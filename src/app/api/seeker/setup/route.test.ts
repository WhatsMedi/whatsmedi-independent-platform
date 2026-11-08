import { beforeEach, describe, expect, it, vi } from 'vitest'
import { POST } from './route'
const mocks = vi.hoisted(() => ({ account: vi.fn(), rpc: vi.fn() }))
vi.mock('@/lib/auth/account', () => ({ getCurrentAccount: mocks.account, toErrorResponse: () => Response.json({error:'Unauthorized'},{status:401}) }))
vi.mock('@/lib/flows/admin-client', () => ({ supabaseAdmin: () => ({ rpc: mocks.rpc }) }))
const origin = 'https://whatsmedi.example'
function request(body: unknown = {consent:true,consentVersion:'whatsmedi-personal-continuity-v1'}, from = origin) {
  return new Request(`${origin}/api/seeker/setup`, {method:'POST',headers:{Origin:from,'Content-Type':'application/json','Idempotency-Key':'request-key-123'},body:JSON.stringify(body)})
}
beforeEach(() => { vi.clearAllMocks(); mocks.account.mockResolvedValue({accountId:'server-account',userId:'server-user'}); mocks.rpc.mockResolvedValue({data:{personId:'private-person'},error:null}) })
describe('explicit personal continuity setup', () => {
  it('uses session authority, fixed purpose and explicit versioned consent without exposing identifiers', async () => {
    const response = await POST(request())
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ready:true})
    expect(mocks.rpc).toHaveBeenCalledWith('whatsmedi_seeker_person_provision_self', {p_account:'server-account',p_actor:'server-user',p_key:'request-key-123',p_purpose:'care_coordination',p_consent_version:'whatsmedi-personal-continuity-v1'})
    expect(response.headers.get('cache-control')).toBe('no-store')
  })
  it.each([{consent:false,consentVersion:'whatsmedi-personal-continuity-v1'},{consent:true,consentVersion:'other'},{consent:true,consentVersion:'whatsmedi-personal-continuity-v1',personId:'forged'}])('rejects absent or forged consent and subject selection: %j', async body => {
    expect((await POST(request(body))).status).toBe(400)
    expect(mocks.rpc).not.toHaveBeenCalled()
  })
  it('rejects a cross-origin request before resolving the account', async () => {
    expect((await POST(request(undefined,'https://other.example'))).status).toBe(403)
    expect(mocks.account).not.toHaveBeenCalled()
  })
  it('does not bypass revoked consent or expose database errors', async () => {
    mocks.rpc.mockResolvedValue({error:{code:'42501',message:'private internal row'}})
    const response = await POST(request())
    expect(response.status).toBe(403)
    expect(await response.text()).not.toContain('private internal row')
  })
  it('does not provision without authentication', async () => {
    mocks.account.mockRejectedValue(new Error('no session'))
    expect((await POST(request())).status).toBe(401)
    expect(mocks.rpc).not.toHaveBeenCalled()
  })
})
