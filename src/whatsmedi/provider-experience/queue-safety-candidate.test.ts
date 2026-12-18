import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

const id = (n:number) => '00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const a=id(1), b=id(2), owner=id(3), stranger=id(4), provider=id(5), person=id(6), service=id(7), slot=id(8), r1=id(9), r2=id(10), r3=id(11);
let pg:PGlite;
type Receipt={queueEntryId:string;tokenNumber:number;queueDay:string;state:string;replayed:boolean};
async function checkin(request:string,key:string,account=a,actor=owner){
  return (await pg.query<{value:Receipt}>('select public.whatsmedi_provider_queue_checkin($1,$2,$3,$4) as value',[account,actor,request,key])).rows[0].value;
}
async function transition(queue:string,state:string,key:string,account=a){
  return (await pg.query<{value:Receipt}>('select public.whatsmedi_provider_queue_transition($1,$2,$3,$4,$5) as value',[account,owner,queue,state,key])).rows[0].value;
}
async function count(table:string){return (await pg.query<{n:number}>('select count(*)::int as n from '+table)).rows[0].n;}
describe('queue safety review candidate — disposable fixture',()=>{
 beforeAll(async()=>{
  pg=new PGlite();
  await pg.exec(
    "create role anon; create role authenticated; create role service_role; create schema auth;"+
    "create function auth.role() returns text language sql as $$ select current_setting('request.jwt.claim.role',true) $$;"+
    "create table public.whatsmedi_providers(id uuid primary key,account_id uuid,user_id uuid,active boolean);"+
    "create table public.whatsmedi_provider_requests(id uuid primary key,provider_account_id uuid,provider_id uuid,account_id uuid,person_id uuid,slot_id uuid,appointment_id uuid,state text,correlation_id text);"+
    "create table public.whatsmedi_supply_slots(id uuid primary key,account_id uuid,service_id uuid,timezone text);"+
    "create table public.whatsmedi_provider_service_profiles(service_id uuid primary key,account_id uuid,provider_id uuid,active boolean,queue_enabled boolean);"+
    "create table public.whatsmedi_provider_queue_entries(id uuid primary key default gen_random_uuid(),provider_account_id uuid,provider_id uuid,service_id uuid,request_id uuid unique,appointment_id uuid,person_id uuid,queue_day date,token_number int,state text,checked_in_at timestamptz default now(),called_at timestamptz,started_at timestamptz,completed_at timestamptz,updated_at timestamptz default now(),correlation_id text,unique(provider_account_id,provider_id,queue_day,token_number));"+
    "create table public.whatsmedi_operational_commands(account_id uuid,command_key text,actor_id uuid,operation text,payload jsonb,result jsonb,primary key(account_id,command_key));"+
    "create table public.fixture_consent(account_id uuid,person_id uuid,active boolean,primary key(account_id,person_id));"+
    "create table public.fixture_outbox(account_id uuid,command_key text,recipient_provider uuid,payload jsonb,primary key(account_id,command_key));"+
    "create function public.whatsmedi_supply_owner(p_account uuid,p_actor uuid,p_provider uuid) returns void language plpgsql as $$ begin if not exists(select 1 from public.whatsmedi_providers where account_id=p_account and user_id=p_actor and id=p_provider and active) then raise exception 'Assigned provider ownership required' using errcode='42501'; end if; end $$;"+
    "create function public.whatsmedi_supply_consent(p_account uuid,p_person uuid) returns void language plpgsql as $$ begin if not exists(select 1 from public.fixture_consent where account_id=p_account and person_id=p_person and active) then raise exception 'Current booking authorization required' using errcode='42501'; end if; end $$;"+
    "create function public.whatsmedi_provider_whatsapp_enqueue(p_account uuid,p_provider uuid,p_actor uuid,p_request uuid,p_event_type text,p_template_key text,p_payload jsonb,p_command_key text,p_correlation_id text) returns jsonb language plpgsql as $$ begin if current_setting('fixture.fail_outbox',true)='true' then raise exception 'Injected outbox failure'; end if; insert into public.fixture_outbox values(p_account,p_command_key,p_provider,p_payload) on conflict do nothing; return '{}'::jsonb; end $$;");
  await pg.exec(await readFile(join(process.cwd(),'docs/providerverse/queue-safety-candidate.sql'),'utf8'));
  await pg.query('insert into public.whatsmedi_providers values($1,$2,$3,true)',[provider,a,owner]);
  await pg.query('insert into public.whatsmedi_supply_slots values($1,$2,$3,$4)',[slot,a,service,'Asia/Kolkata']);
  await pg.query('insert into public.whatsmedi_provider_service_profiles values($1,$2,$3,true,true)',[service,a,provider]);
  await pg.query('insert into public.fixture_consent values($1,$2,true)',[b,person]);
  for(const [i,r] of [r1,r2,r3].entries())await pg.query("insert into public.whatsmedi_provider_requests values($1,$2,$3,$4,$5,$6,$7,'accepted',$8)",[r,a,provider,b,person,slot,id(20+i),'fixture-'+i]);
  await pg.exec("select set_config('request.jwt.claim.role','service_role',false)");
 },30000);
 afterAll(async()=>{await pg?.close();});
 it('preserves receipts and tokens, checks authority and rolls back failed outbox writes',async()=>{
  const first=await checkin(r1,'first-checkin');
  expect(first.tokenNumber).toBe(1);
  expect(await checkin(r1,'first-checkin')).toEqual(first);
  await pg.query("update public.whatsmedi_operational_commands set payload=jsonb_set(payload,'{queueDay}',to_jsonb($1::text)),result=jsonb_set(result,'{queueDay}',to_jsonb($1::text)) where command_key='first-checkin'",['2026-01-01']);
  expect((await checkin(r1,'first-checkin')).queueDay).toBe('2026-01-01');
  expect((await checkin(r1,'new-key')).queueEntryId).toBe(first.queueEntryId);
  expect(await count('public.fixture_outbox')).toBe(1);
  const second=await checkin(r2,'second-checkin');
  expect(second.tokenNumber).toBe(2);
  await expect(checkin(r2,'first-checkin')).rejects.toThrow(/Command conflict/);
  await expect(checkin(r1,'foreign',b)).rejects.toThrow(/outside provider account/);
  await expect(checkin(r1,'nonowner',a,stranger)).rejects.toThrow(/ownership required/);
  const called=await transition(first.queueEntryId,'CALLED','call-first');
  await transition(first.queueEntryId,'IN_SERVICE','start-first');
  const notifications=await count('public.fixture_outbox');
  expect(await transition(first.queueEntryId,'CALLED','call-first')).toEqual(called);
  expect(await count('public.fixture_outbox')).toBe(notifications);
  expect((await pg.query<{state:string}>('select state from public.whatsmedi_provider_queue_entries where id=$1',[first.queueEntryId])).rows[0].state).toBe('IN_SERVICE');
  await expect(transition(first.queueEntryId,'COMPLETED','call-first')).rejects.toThrow(/Command conflict/);
  await expect(transition(second.queueEntryId,'COMPLETED','skip-waiting')).rejects.toThrow(/Invalid queue transition/);
  await pg.exec('update public.fixture_consent set active=false');
  await expect(checkin(r1,'first-checkin')).rejects.toThrow(/booking authorization required/);
  await expect(transition(second.queueEntryId,'CALLED','revoked')).rejects.toThrow(/booking authorization required/);
  await pg.exec('update public.fixture_consent set active=true');
  await pg.query("update public.whatsmedi_provider_requests set state='cancelled' where id=$1",[r2]);
  await expect(transition(second.queueEntryId,'CALLED','cancelled')).rejects.toThrow(/Accepted provider request required/);
  await pg.exec("select set_config('fixture.fail_outbox','true',false)");
  await expect(checkin(r3,'failed-outbox')).rejects.toThrow(/Injected outbox failure/);
  await pg.exec("select set_config('fixture.fail_outbox','false',false)");
  expect(await count('public.whatsmedi_provider_queue_entries')).toBe(2);
  expect((await pg.query<{n:number}>("select count(*)::int as n from public.whatsmedi_operational_commands where command_key='failed-outbox'")).rows[0].n).toBe(0);
 },30000);
 it('denies direct anonymous and authenticated execution',async()=>{
  for(const role of ['anon','authenticated']){
   await pg.exec('set role '+role);
   try {await expect(checkin(r3,'direct-client')).rejects.toThrow(/permission denied/);}
   finally {await pg.exec('reset role');}
  }
 });
});
