import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const [a,b,p,s,s2,o,f,implicit,foreign]=Array.from({length:9},(_,i)=>id(i+1));
let pg:PGlite;
const q=(sql:string,params:unknown[]=[])=>pg.query(sql,params);
const auth=async(actor:string,action='READ_QUEUE',service=s,account=a)=>(await pg.query<{value:string}>('select public.whatsmedi_reception_authorize($1,$2,$3,$4,$5) as value',[account,p,service,actor,action])).rows[0].value;
const manage=(action:string,staff=f,expiry:string|null=null,actor=o,service=s)=>q('select public.whatsmedi_reception_manage($1,$2,$3,$4,$5,$6,$7)',[a,p,service,actor,staff,action,expiry]);
const expires=()=>new Date(Date.now()+3600000).toISOString();
describe('reception authority candidate — disposable database',()=>{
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
 },30000);
 afterAll(async()=>{await pg?.close()});
 it('enforces explicit time-bounded service delegation and owner-only clinical transitions',async()=>{
 await pg.exec('set role service_role');
 try{
 expect(await auth(o,'START')).toBe('owner');
 await expect(auth(f)).rejects.toThrow(/authority denied/i);
 await expect(manage('grant',implicit,expires())).rejects.toThrow(/explicit front desk/i);
 await expect(manage('grant',foreign,expires())).rejects.toThrow(/explicit front desk/i);
 await expect(manage('grant',o,expires())).rejects.toThrow(/invalid delegation/i);
 await expect(manage('grant',implicit,expires(),f)).rejects.toThrow(/ownership required/i);
 await expect(manage('grant',f,new Date(Date.now()+25*3600000).toISOString())).rejects.toThrow(/within 24 hours/i);
 await manage('grant',f,expires());
 for(const action of ['READ_QUEUE','CHECK_IN','CALL','CANCEL','NO_SHOW'])expect(await auth(f,action)).toBe('reception');
 for(const action of ['START','COMPLETE'])await expect(auth(f,action)).rejects.toThrow(/authority denied/i);
 await expect(auth(f,'READ_QUEUE',s2)).rejects.toThrow(/authority denied/i);
 await expect(auth(f,'READ_QUEUE',s,b)).rejects.toThrow(/authority denied/i);
 await pg.exec('update public.whatsmedi_provider_service_profiles set reception_enabled=false');
 await expect(auth(f)).rejects.toThrow(/authority denied/i);
 await manage('revoke');
 await pg.exec('update public.whatsmedi_provider_service_profiles set reception_enabled=true');
 await expect(auth(f)).rejects.toThrow(/authority denied/i);
 await manage('grant',f,expires());
 await pg.exec("update public.whatsmedi_reception_delegations set granted_at=now()-interval '2 hours',expires_at=now()-interval '1 hour'");
 await expect(auth(f)).rejects.toThrow(/authority denied/i);
 await manage('grant',f,expires());
 await pg.exec("update public.whatsmedi_staff_roles set role='operations' where user_id='"+f+"'");
 await expect(auth(f)).rejects.toThrow(/authority denied/i);
 await pg.exec("update public.whatsmedi_staff_roles set role='front_desk' where user_id='"+f+"'");
 await pg.exec('update public.whatsmedi_providers set active=false');
 await expect(auth(f)).rejects.toThrow(/authority denied/i);
 await manage('revoke');
 const audit=await pg.query<{n:number}>('select count(*)::int as n from public.whatsmedi_ai_audit');
 expect(audit.rows[0].n).toBe(5);
 }finally{await pg.exec('reset role')}
 },30000);
 it('denies direct client execution and table access',async()=>{
 for(const role of ['anon','authenticated']){
 await pg.exec('set role '+role);
 try{
 await expect(auth(f)).rejects.toThrow(/permission denied/i);
 await expect(manage('grant',f,expires())).rejects.toThrow(/permission denied/i);
 await expect(q('select * from public.whatsmedi_reception_delegations')).rejects.toThrow(/permission denied/i);
 }finally{await pg.exec('reset role')}
 }
 });
});
