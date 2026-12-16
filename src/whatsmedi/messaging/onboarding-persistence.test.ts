import { PGlite } from '@electric-sql/pglite'
import { readFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { advanceOnboardingText } from './onboarding-text'
import { createOnboardingSession, normalizeWhatsAppSender, type OnboardingSession } from './onboarding-state'
let db:PGlite
const account=randomUUID(),conversation=randomUUID(),contact=randomUUID()
async function load(message:string,create=false,requestedAccount=account) {
  return (await db.query<{value:{ id: string; version: number; session: OnboardingSession; duplicate: boolean }}>("select whatsmedi_whatsapp_onboarding_read($1,$2,$3,'phone-number-id','919900000001','',$4) value",[requestedAccount,conversation,message,create])).rows[0].value
}
async function inbound(id:string,text:string) {
  await db.query("insert into messages values($1,$2,$3,'customer','text',$4)",[randomUUID(),conversation,id,text])
}
async function commit(message:string,version:number,session:unknown,reply='Question',template='onboarding_question') {
  return (await db.query<{value:Record<string,unknown>}>('select whatsmedi_whatsapp_onboarding_commit($1,$2,$3,$4,$5,$6,$7) value',[account,conversation,message,version,JSON.stringify(session),reply,template])).rows[0].value
}
beforeAll(async()=>{
  db=new PGlite();await db.waitReady
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;
    create function auth.role() returns text language sql as $$select coalesce(nullif(current_setting('test.role',true),''),'service_role')$$;
    create table accounts(id uuid primary key);
    create table contacts(id uuid primary key,account_id uuid references accounts(id),phone_normalized text,wa_user_id text);
    create table conversations(id uuid primary key,account_id uuid references accounts(id),contact_id uuid references contacts(id));
    create table whatsapp_config(account_id uuid references accounts(id),phone_number_id text);
    create table messages(id uuid primary key,conversation_id uuid references conversations(id),message_id text,sender_type text,content_type text,content_text text);
  `)
  await db.exec(await readFile('supabase/migrations/20261107174721_whatsapp_conversational_onboarding.sql','utf8'))
  await db.query('insert into accounts values($1)',[account])
  await db.query("insert into contacts values($1,$2,'919900000001',null)",[contact,account])
  await db.query('insert into conversations values($1,$2,$3)',[conversation,account,contact])
  await db.query("insert into whatsapp_config values($1,'phone-number-id')",[account])
},30000)
afterAll(async()=>{if(db)await db.close()})
describe('durable WhatsApp onboarding and outbox',()=>{
  it('persists normal-text seeker intake, reloads each turn and atomically queues one reply per inbound',async()=>{
    const texts=['Hi','Synthetic Name','English','SEEKER','AGREE','MY CARE','CONFIRM']
    for(const [index,text]of texts.entries()){
      const message=`inbound-${index}`;await inbound(message,text)
      const stored=await load(message,index===0)
      const session=stored.version===0?createOnboardingSession(account,normalizeWhatsAppSender('919900000001'),stored.id):stored.session
      const next=advanceOnboardingText(session,message,text)
      expect(await commit(message,stored.version,next.session,next.reply,next.outbox.template)).toMatchObject({duplicate:false,state:'queued'})
      expect(await commit(message,stored.version,next.session,next.reply,next.outbox.template)).toMatchObject({duplicate:true})
    }
    const stored=await load('inbound-6')
    expect(stored.session.state).toBe('ONBOARDING_RECORDED');expect(stored.duplicate).toBe(true)
    expect((await db.query<{n:number}>('select count(*)::int n from whatsmedi_whatsapp_onboarding_outbox')).rows[0].n).toBe(7)
  })
  it('rejects stale concurrent updates without overwriting saved details',async()=>{
    await inbound('parallel-a','STATUS');await inbound('parallel-b','STATUS')
    const a=await load('parallel-a'),b=await load('parallel-b')
    const next=advanceOnboardingText(a.session,'parallel-a','STATUS');await commit('parallel-a',a.version,next.session)
    await expect(commit('parallel-b',b.version,b.session)).rejects.toMatchObject({code:'40001'})
  })
  it('binds read access to persisted inbound, tenant and exact channel sender',async()=>{
    await expect(load('inbound-0',false,randomUUID())).rejects.toMatchObject({code:'42501'})
    await expect(load('nonexistent')).rejects.toMatchObject({code:'42501'})
    await expect(db.query("select whatsmedi_whatsapp_onboarding_read($1,$2,'inbound-0','phone-number-id','919900000002','',false)",[account,conversation])).rejects.toMatchObject({code:'42501'})
  })
  it('does not permit a transport caller to mark onboarding as verified or eligible',async()=>{
    await inbound('forged','CONFIRM');const current=await load('forged')
    await expect(commit('forged',current.version,{...current.session,state:'ELIGIBLE'})).rejects.toMatchObject({code:'22023'})
    await expect(commit('forged',current.version,{...current.session,state:null})).rejects.toMatchObject({code:'22023'})
  })
  it('suppresses pending onboarding replies after opt-out and does not queue unsolicited restart prompts',async()=>{
    await inbound('stop','STOP');let current=await load('stop');let next=advanceOnboardingText(current.session,'stop','STOP')
    await commit('stop',current.version,next.session,next.reply,next.outbox.template)
    expect((await db.query<{n:number}>("select count(*)::int n from whatsmedi_whatsapp_onboarding_outbox where state='queued'")).rows[0].n).toBe(1)
    await inbound('after-stop','Hi');current=await load('after-stop');next=advanceOnboardingText(current.session,'after-stop','Hi')
    expect(await commit('after-stop',current.version,next.session,next.reply,next.outbox.template)).toMatchObject({state:'suppressed'})
  })
  it('denies browser database roles and direct table access',async()=>{
    const permissions=await db.query<{allowed:boolean}>("select has_table_privilege('authenticated','whatsmedi_whatsapp_onboarding_sessions','SELECT') allowed")
    expect(permissions.rows[0].allowed).toBe(false)
    await db.exec("select set_config('test.role','authenticated',false)")
    try{await expect(load('inbound-0')).rejects.toMatchObject({code:'42501'})}finally{await db.exec("select set_config('test.role','service_role',false)")}
  })
})
