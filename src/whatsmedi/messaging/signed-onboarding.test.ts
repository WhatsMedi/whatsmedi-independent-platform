import { beforeEach, describe, expect, it, vi } from 'vitest'
import { handleSignedOnboarding } from './signed-onboarding'
import { buildWhatsAppHandoff } from './whatsapp-handoff'
const mocks=vi.hoisted(()=>({verify:vi.fn(),rpc:vi.fn()}))
vi.mock('@/lib/whatsapp/webhook-signature',()=>({verifyMetaWebhookSignature:mocks.verify}))
const raw=JSON.stringify({entry:[{changes:[{value:{metadata:{phone_number_id:'phone'},messages:[{id:'message',type:'text',from:'919900000001',text:{body:'Hi'}}]}}]}]})
const input={accountId:'tenant',conversationId:'conversation',messageId:'message',phoneNumberId:'phone',rawBody:raw,signature:'verified-in-test'}
const db={rpc:mocks.rpc} as never
beforeEach(()=>{vi.clearAllMocks();mocks.verify.mockReturnValue(true);mocks.rpc.mockResolvedValueOnce({data:{id:'session',version:0,session:{},text:'Hi',duplicate:false},error:null}).mockResolvedValue({data:{state:'queued',duplicate:false},error:null})})
describe('verified inbound onboarding boundary',()=>{
  it('queues a reply from the persisted signed inbound without claiming live delivery',async()=>{
    expect(await handleSignedOnboarding(db,input)).toEqual({handled:true,state:'queued',duplicate:false})
    expect(mocks.rpc.mock.calls[1][1]).toMatchObject({p_account:'tenant',p_conversation:'conversation',p_message:'message',p_version:0,p_session:{state:'LANGUAGE'}})
  })
  it('connects a website provider greeting to intake without granting provider authority or consent',async()=>{
    const text=new URL(buildWhatsAppHandoff('provider')).searchParams.get('text')!
    const envelope=JSON.parse(raw);envelope.entry[0].changes[0].value.messages[0].text.body=text
    mocks.rpc.mockReset().mockResolvedValueOnce({data:{id:'session',version:0,session:{},text,duplicate:false},error:null}).mockResolvedValue({data:{state:'queued',duplicate:false},error:null})
    await handleSignedOnboarding(db,{...input,rawBody:JSON.stringify(envelope)})
    expect(mocks.rpc.mock.calls[0][1].p_create).toBe(true)
    expect(mocks.rpc.mock.calls[1][1].p_session).toMatchObject({state:'LANGUAGE'})
    expect(mocks.rpc.mock.calls[1][1].p_session.role).toBeUndefined()
    expect(mocks.rpc.mock.calls[1][1].p_session.consent).toBeUndefined()
  })
  it('rejects an invalid signature before any database operation',async()=>{
    mocks.verify.mockReturnValue(false);await expect(handleSignedOnboarding(db,input)).rejects.toThrow('Verified WhatsApp inbound required');expect(mocks.rpc).not.toHaveBeenCalled()
  })
  it('rejects mismatched signed messages and business-number identifiers',async()=>{
    await expect(handleSignedOnboarding(db,{...input,messageId:'other'})).rejects.toThrow('message mismatch')
    await expect(handleSignedOnboarding(db,{...input,phoneNumberId:'other'})).rejects.toThrow('message mismatch')
    expect(mocks.rpc).not.toHaveBeenCalled()
  })
  it('leaves existing governed healthcare commands to their authorised handlers',async()=>{
    const envelope=JSON.parse(raw);envelope.entry[0].changes[0].value.messages[0].text.body='/health supply.appointment'
    expect(await handleSignedOnboarding(db,{...input,rawBody:JSON.stringify(envelope)})).toEqual({handled:false})
    expect(mocks.rpc).not.toHaveBeenCalled()
  })
  it('does not enqueue a duplicate reply after a webhook replay',async()=>{
    mocks.rpc.mockReset().mockResolvedValue({data:{duplicate:true},error:null})
    expect(await handleSignedOnboarding(db,input)).toEqual({handled:true,duplicate:true});expect(mocks.rpc).toHaveBeenCalledTimes(1)
  })
  it('rejects a forged session tenant before committing state',async()=>{
    mocks.rpc.mockReset().mockResolvedValue({data:{id:'session',version:1,session:{id:'session',tenantId:'other'},text:'Hi',duplicate:false},error:null})
    await expect(handleSignedOnboarding(db,input)).rejects.toThrow('scope mismatch');expect(mocks.rpc).toHaveBeenCalledTimes(1)
  })
})

