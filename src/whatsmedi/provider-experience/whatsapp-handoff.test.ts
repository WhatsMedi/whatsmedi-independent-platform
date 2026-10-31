import { beforeAll, afterAll, it, expect, vi } from 'vitest';
import { randomUUID, createHmac } from 'node:crypto';
import { createOperationalDatabase } from '@/whatsmedi/operations/testing/database';
import { authorizeAccountAccess } from '@/whatsmedi/operations/account-authorization';
import type { AccountAuthorization } from '@/whatsmedi/operations/account-authorization';
import { operate } from '@/whatsmedi/operations/service';
vi.mock('@/lib/whatsapp/send-message',()=>({sendMessageToConversation:vi.fn().mockResolvedValue({})}));
import { sendMessageToConversation } from '@/lib/whatsapp/send-message';
import { handleSignedProviderInbound } from './whatsapp-handoff';
let fixture: Awaited<ReturnType<typeof createOperationalDatabase>>;
const actorIds={accountId:randomUUID(),userId:randomUUID()};
let actor: AccountAuthorization;
let contactId:string,conversationId:string;
beforeAll(async()=>{
 vi.stubEnv('META_APP_SECRET','synthetic-signature-secret'); vi.stubEnv('NEXT_PUBLIC_SITE_URL','https://whatsmedi.example');
 fixture=await createOperationalDatabase();
 await fixture.sql().query("insert into auth.users values($1,'919988880011',now())",[actorIds.userId]);
 await fixture.sql().query('insert into accounts values($1,$2)',[actorIds.accountId,actorIds.userId]);
 await fixture.sql().query("insert into profiles values($1,$2,'owner')",[actorIds.userId,actorIds.accountId]);
 actor=await authorizeAccountAccess(fixture.db,{userId:actorIds.userId,requestedAccountId:actorIds.accountId,minimumRole:'agent'});
 await operate(fixture.db,actor,randomUUID(),'provision',{displayName:'SYNTHETIC',organisationName:'SYNTHETIC',clinicName:'SYNTHETIC'});
 contactId=(await fixture.sql().query<{id:string}>('select id from contacts where account_id=$1',[actor.accountId])).rows[0].id;
 conversationId=randomUUID();
 await fixture.sql().query('insert into conversations values($1,$2,$3,$4)',[conversationId,actor.accountId,actor.userId,contactId]);
 await fixture.sql().query("insert into whatsapp_config values($1,'synthetic-channel','connected')",[actor.accountId]);
},30000);
afterAll(async()=>{vi.unstubAllEnvs();await fixture?.close();});
async function input(phone='919988880011') {
 const messageId=randomUUID();
 const rawBody=JSON.stringify({entry:[{changes:[{value:{metadata:{phone_number_id:'synthetic-channel'},messages:[{id:messageId,from:phone,type:'text',text:{body:'/provider'}}]}}]}]});
 await fixture.sql().query("insert into messages(id,conversation_id,sender_type,status,message_id,content_text) values($1,$2,'customer','delivered',$3,'/provider')",[randomUUID(),conversationId,messageId]);
 return {rawBody,signature:'sha256='+createHmac('sha256','synthetic-signature-secret').update(rawBody).digest('hex'),accountId:actor.accountId,contactId,conversationId,messageId,phoneNumberId:'synthetic-channel'};
}
it('requires a real signature; phone and canonical provider alone do not authorize',async()=>{
 expect(await handleSignedProviderInbound(fixture.db,{...await input(),signature:null})).toEqual({status:'denied'});
 expect(sendMessageToConversation).not.toHaveBeenCalled();
});
it('sends aggregate-only authenticated handoff once and durably denies replay',async()=>{
 const request=await input();
 expect(await handleSignedProviderInbound(fixture.db,request)).toEqual({status:'sent'});
 expect(await handleSignedProviderInbound(fixture.db,request)).toEqual({status:'denied'});
 expect(sendMessageToConversation).toHaveBeenCalledTimes(1);
 const text=vi.mocked(sendMessageToConversation).mock.calls[0][2];
 expect(text).toMatchObject({messageType:'text'});
 expect(JSON.stringify(text)).toContain('/provider/handoff#');
 const audit=await fixture.sql().query<{metadata:{reason?:string}}>("select metadata from whatsmedi_ai_audit where correlation_id=$1",[request.messageId]);
 expect(audit.rows.some(r=>r.metadata.reason==='replayed_inbound')).toBe(true);
 const tokens=await fixture.sql().query<{token_hash:string}>('select token_hash from whatsmedi_provider_handoffs');
 expect(tokens.rows).toHaveLength(1);expect(tokens.rows[0].token_hash).toMatch(/^[a-f0-9]{64}$/);
});
it('denies a signed unrelated sender, wrong channel, message substitution and inactive membership',async()=>{
 expect(await handleSignedProviderInbound(fixture.db,await input('919988880012'))).toEqual({status:'denied'});
 expect(await handleSignedProviderInbound(fixture.db,{...await input(),phoneNumberId:'foreign-channel'})).toEqual({status:'denied'});
 expect(await handleSignedProviderInbound(fixture.db,{...await input(),messageId:randomUUID()})).toEqual({status:'denied'});
 await fixture.sql().query("update whatsmedi_person_accounts set status='inactive' where account_id=$1",[actor.accountId]);
 expect(await handleSignedProviderInbound(fixture.db,await input())).toEqual({status:'denied'});
});
it('denies cross-account persisted context and records denial without a handoff',async()=>{
 const other=randomUUID();await fixture.sql().query('insert into accounts(id) values($1)',[other]);
 const request={...await input(),accountId:other};
 expect(await handleSignedProviderInbound(fixture.db,request)).toEqual({status:'denied'});
 const rows=await fixture.sql().query<{metadata:{decision:string}}>('select metadata from whatsmedi_ai_audit where account_id=$1',[other]);
 expect(rows.rows[0].metadata.decision).toBe('denied');
});
