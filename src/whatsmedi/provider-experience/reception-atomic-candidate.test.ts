import { createReceptionBoundary } from './reception-api-candidate';
import { createReceptionRpcBackend } from './reception-rpc-adapter';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const [a,b,p,s,s2,o,f,implicit,foreign]=Array.from({length:9},(_,i)=>id(i+1));
let pg:PGlite;
const q=(sql:string,params:unknown[]=[])=>pg.query(sql,params);
const manage=(action:string,staff=f,expiry:string|null=null,actor=o,service=s)=>q('select public.whatsmedi_reception_manage($1,$2,$3,$4,$5,$6,$7)',[a,p,service,actor,staff,action,expiry]);
const expires=()=>new Date(Date.now()+3600000).toISOString();
describe('atomic reception HTTP-to-SQL integration — disposable database',()=>{
 beforeAll(async()=>{
 pg=new PGlite();
 await pg.exec("create role anon; create role authenticated; create role service_role bypassrls; create schema auth;"+
 "create table auth.users(id uuid primary key,phone_confirmed_at timestamptz);"+
 "create table public.profiles(account_id uuid,user_id uuid primary key,account_role text not null);"+
 "create table public.whatsmedi_staff_roles(account_id uuid,user_id uuid,role text not null,primary key(account_id,user_id));"+
 "create table public.whatsmedi_providers(id uuid primary key,account_id uuid,user_id uuid,active boolean,mobile_verified_at timestamptz,unique(account_id,id));"+
 "create table public.whatsmedi_services(id uuid primary key,account_id uuid,provider_id uuid,active boolean);"+
 "create table public.whatsmedi_provider_service_profiles(service_id uuid primary key,account_id uuid,provider_id uuid,active boolean,queue_enabled boolean,reception_enabled boolean);"+
 "create table public.whatsmedi_ai_audit(account_id uuid,correlation_id text,action text,metadata jsonb);"+
 "grant usage on schema auth to service_role; grant select,update on auth.users,public.profiles,public.whatsmedi_staff_roles,public.whatsmedi_providers,public.whatsmedi_services,public.whatsmedi_provider_service_profiles to service_role;"+
 "grant select,insert on public.whatsmedi_ai_audit to service_role;");
 await pg.exec(await readFile(join(process.cwd(),'docs/providerverse/reception-authority-candidate.sql'),'utf8'));
 for(const user of [o,f,implicit,foreign])await q('insert into auth.users values($1,now())',[user]);
 await q("insert into public.profiles values($1,$2,'owner'),($1,$3,'agent'),($1,$4,'agent'),($5,$6,'agent')",[a,o,f,implicit,b,foreign]);
 await q("insert into public.whatsmedi_staff_roles values($1,$2,'front_desk'),($3,$4,'front_desk')",[a,f,b,foreign]);
 await q('insert into public.whatsmedi_providers values($1,$2,$3,true,now())',[p,a,o]);
 for(const service of [s,s2]){await q('insert into public.whatsmedi_services values($1,$2,$3,true)',[service,a,p]);await q('insert into public.whatsmedi_provider_service_profiles values($1,$2,$3,true,true,true)',[service,a,p]);}

 await pg.exec(
 "create table public.whatsmedi_provider_requests(id uuid primary key,provider_account_id uuid,provider_id uuid,account_id uuid,person_id uuid,slot_id uuid,appointment_id uuid,state text,correlation_id text);"+
 "create table public.whatsmedi_supply_slots(id uuid primary key,account_id uuid,service_id uuid,timezone text);"+
 "create table public.whatsmedi_provider_queue_entries(id uuid primary key default gen_random_uuid(),provider_account_id uuid,provider_id uuid,service_id uuid,request_id uuid unique,appointment_id uuid,person_id uuid,queue_day date,token_number int,state text,checked_in_at timestamptz default now(),called_at timestamptz,started_at timestamptz,completed_at timestamptz,updated_at timestamptz default now(),correlation_id text,unique(provider_account_id,provider_id,queue_day,token_number));"+
 "create table public.whatsmedi_operational_commands(account_id uuid,command_key text,actor_id uuid,operation text,payload jsonb,result jsonb,primary key(account_id,command_key));"+
 "create table public.fixture_consent(account_id uuid,person_id uuid,active boolean,primary key(account_id,person_id));"+
 "create table public.fixture_outbox(account_id uuid,command_key text,actor_id uuid,payload jsonb,primary key(account_id,command_key));"+
 "create function public.whatsmedi_supply_consent(p_account uuid,p_person uuid) returns void language plpgsql as $$ begin if not exists(select 1 from public.fixture_consent where account_id=p_account and person_id=p_person and active) then raise exception 'Current booking authorization required' using errcode='42501'; end if; end $$;"+
 "create function public.whatsmedi_provider_whatsapp_enqueue(p_account uuid,p_provider uuid,p_actor uuid,p_request uuid,p_event_type text,p_template_key text,p_payload jsonb,p_command_key text,p_correlation_id text) returns jsonb language plpgsql as $$ begin if current_setting('fixture.fail_outbox',true)='true' then raise exception 'Injected outbox failure'; end if; insert into public.fixture_outbox values(p_account,p_command_key,p_actor,p_payload) on conflict do nothing; return '{}'::jsonb; end $$;"+
 "grant select,update on public.whatsmedi_provider_requests,public.whatsmedi_supply_slots,public.fixture_consent to service_role;"+
 "grant select,insert,update on public.whatsmedi_provider_queue_entries,public.whatsmedi_operational_commands,public.fixture_outbox to service_role;");
 await pg.exec(await readFile(join(process.cwd(),'docs/providerverse/reception-atomic-candidate.sql'),'utf8'));
 await q('insert into public.fixture_consent values($1,$2,true)',[b,id(10)]);
 await q('insert into public.whatsmedi_supply_slots values($1,$2,$3,$4)',[id(11),a,s,'Asia/Kolkata']);
 for(const n of [12,13,14])await q("insert into public.whatsmedi_provider_requests values($1,$2,$3,$4,$5,$6,$7,'accepted',$8)",[id(n),a,p,b,id(10),id(11),id(n+10),'fixture-'+n]);
 },30000);
 afterAll(async()=>{await pg?.close()});
 it('executes API commands with the real scoped SQL authorization, strips private fields, and denies revoked access',async()=>{
 await pg.exec('set role service_role');
 try {
 let actor=f;
 // Deliberately allow only the three known SQL routines; the fixture does not use the live Data API.
 const signatures:Record<string,string[]> = {
 'whatsmedi_reception_queue_read':['p_account','p_actor','p_provider','p_service'],
 'whatsmedi_reception_queue_checkin':['p_account','p_actor','p_provider','p_service','p_request','p_key'],
 'whatsmedi_reception_queue_transition':['p_account','p_actor','p_provider','p_service','p_queue','p_state','p_key']
 };
 const backend=createReceptionRpcBackend({rpc:async(name,args)=>{
 const keys=signatures[name];if(!keys)throw Error('Unexpected RPC');
 try {const result=await pg.query<{value:unknown}>('select public.'+name+'('+keys.map((_,i)=>'$'+(i+1)).join(',')+') as value',keys.map(k=>args[k]));return {data:result.rows[0].value,error:null};}
 catch(error){return {data:null,error};}
 }},async()=>({accountId:a,userId:actor}));
 const origin='https://review.example.invalid';
 const handler=createReceptionBoundary(backend,{environment:'test',enabled:true,approvedOrigin:origin});
 const get=(service=s)=>handler(new Request(origin+'/queue?providerId='+p+'&serviceId='+service));
 const post=(action:string,resourceId:string,key:string,service=s)=>handler(new Request(origin+'/queue',{method:'POST',headers:{origin,'content-type':'application/json','idempotency-key':key},body:JSON.stringify({providerId:p,serviceId:service,action,resourceId})}));
 expect((await get()).status).toBe(403);
 await manage('grant',f,expires());
 expect((await get(s2)).status).toBe(403);
 const created=await post('CHECK_IN',id(12),id(100));
 expect(created.status).toBe(200);
 const receipt=(await created.json()).data;
 expect(receipt.tokenNumber).toBe(1);
 expect(receipt.state).toBe('WAITING');
 expect(Object.keys(receipt).sort()).toEqual(['queueDay','queueEntryId','state','tokenNumber']);
 expect(await (await post('CHECK_IN',id(12),id(100))).json()).toEqual({data:receipt});
 expect((await post('CHECK_IN',id(13),id(100))).status).toBe(409);
 expect((await post('CHECK_IN',id(12),id(101),s2)).status).toBe(403);
 expect((await post('START',receipt.queueEntryId,id(102))).status).toBe(403);
 expect((await post('CALL',receipt.queueEntryId,id(103))).status).toBe(200);
 actor=o;
 expect((await post('START',receipt.queueEntryId,id(104))).status).toBe(200);
 actor=f;
 expect((await post('CALL',receipt.queueEntryId,id(103))).status).toBe(200);
 const list=await get();
 expect(list.status).toBe(200);
 expect(await list.json()).toEqual({data:{entries:[{...receipt,state:'IN_SERVICE'}]}});
 expect((await post('COMPLETE',receipt.queueEntryId,id(105))).status).toBe(403);
 expect((await post('CANCEL',receipt.queueEntryId,id(109))).status).toBe(403);
 expect((await pg.query<{state:string}>('select state from public.whatsmedi_provider_queue_entries where id=$1',[receipt.queueEntryId])).rows[0].state).toBe('IN_SERVICE');
 // A failed outbox insert must roll back the whole check-in.
 await pg.exec("select set_config('fixture.fail_outbox','true',false)");
 expect((await post('CHECK_IN',id(13),id(106))).status).toBe(503);
 await pg.exec("select set_config('fixture.fail_outbox','false',false)");
 expect((await pg.query<{n:number}>('select count(*)::int as n from public.whatsmedi_provider_queue_entries')).rows[0].n).toBe(1);
 expect((await post('CHECK_IN',id(13),id(106))).status).toBe(200);
 await pg.exec('update public.fixture_consent set active=false');
 expect((await get()).status).toBe(403);
 expect((await post('CALL',receipt.queueEntryId,id(103))).status).toBe(403);
 await pg.exec('update public.fixture_consent set active=true');
 await manage('revoke');
 expect((await get()).status).toBe(403);
 expect((await post('CHECK_IN',id(14),id(107))).status).toBe(403);
 actor=o;
 expect((await post('COMPLETE',receipt.queueEntryId,id(108))).status).toBe(200);
 }finally{await pg.exec('reset role')}
 },30000);
});
