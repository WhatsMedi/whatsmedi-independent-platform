import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

const account = '10000000-0000-0000-0000-000000000001';
const other = '10000000-0000-0000-0000-000000000002';
const owner = '20000000-0000-0000-0000-000000000001';
const reviewer = '20000000-0000-0000-0000-000000000002';
const outsider = '20000000-0000-0000-0000-000000000003';
const provider = '30000000-0000-0000-0000-000000000001';
let pg: PGlite;

async function command(actor: string, action: string, revision: number, name: string | null = null, scope = account) {
  const result = await pg.query<{ result: {revision: number; state: string; publicListingEnabled: boolean} }>(
    'select public.whatsmedi_prepare_provider_publication($1::uuid,$2::uuid,$3::uuid,$4::text,$5::integer,$6::text) as result',
    [scope,actor,provider,action,revision,name]);
  return result.rows[0].result;
}

describe('private publication SQL candidate (disposable database)', () => {
  beforeAll(async () => {
    pg = new PGlite();
    // Minimal schema fixture: mirrors the columns inspected in the canonical
    // migrations. Full migration-chain validation remains a separate gate.
    await pg.exec("create role anon; create role authenticated; create role service_role bypassrls; create schema auth;");
    await pg.exec([
      'create table auth.users(id uuid primary key)',
      'create table public.profiles(account_id uuid,user_id uuid primary key,account_role text)',
      'create table public.whatsmedi_providers(account_id uuid,id uuid,user_id uuid,professional_verification text,verification_expires_at timestamptz,primary key(account_id,id))',
      "create table public.whatsmedi_provider_activation_profiles(account_id uuid,provider_id uuid,provider_type text,lifecycle_state text,verification_status text,public_listing_enabled boolean not null default false check(public_listing_enabled=false))",
      'create table public.whatsmedi_ai_audit(account_id uuid,correlation_id text,action text,metadata jsonb)',
      'grant select,update on public.profiles,public.whatsmedi_providers,public.whatsmedi_provider_activation_profiles to service_role',
      'grant insert,select on public.whatsmedi_ai_audit to service_role',
    ].join(';')+';');
    for(const id of [owner,reviewer,outsider]) await pg.query('insert into auth.users values($1)',[id]);
    await pg.query("insert into public.profiles values($1,$2,'owner'),($1,$3,'admin'),($4,$5,'owner')",[account,owner,reviewer,other,outsider]);
    await pg.query("insert into public.whatsmedi_providers values($1,$2,$3,'verified',now()+interval '1 day')",[account,provider,owner]);
    await pg.query("insert into public.whatsmedi_provider_activation_profiles values($1,$2,'CLINIC','pending_review','verified',false)",[account,provider]);
    await pg.exec(await readFile(join(process.cwd(),'docs/providerverse/publication-candidate.sql'),'utf8'));
  },30000);
  afterAll(async()=>{await pg?.close();});
  it('executes the actual private SQL transaction path and denies unsafe transitions',async()=>{
    await pg.exec('set role service_role');
    try {
      await expect(command(outsider,'save',0,'Other Clinic',other)).rejects.toThrow(/outside account/i);
      expect(await command(owner,'save',0,'Demo Clinic')).toEqual({revision:1,state:'draft',publicListingEnabled:false});
      await expect(command(reviewer,'approve',1)).rejects.toThrow(/invalid publication state/i);
      await expect(command(owner,'approve',1)).rejects.toThrow(/independent review/i);
      await expect(command(owner,'consent',0)).rejects.toThrow(/stale/i);
      expect((await command(owner,'consent',1)).state).toBe('consented');
      expect((await command(reviewer,'approve',1)).state).toBe('approved');
      expect((await command(owner,'save',1,'Revised Clinic')).state).toBe('draft');
      await expect(command(reviewer,'approve',1)).rejects.toThrow(/stale/i);
      await pg.query("update public.whatsmedi_providers set verification_expires_at=now()-interval '1 second' where id=$1",[provider]);
      await expect(command(owner,'consent',2)).rejects.toThrow(/current provider verification/i);
      expect(await command(owner,'withdraw',2)).toEqual({revision:3,state:'withdrawn',publicListingEnabled:false});
      await expect(command(reviewer,'approve',3)).rejects.toThrow(/current provider verification/i);
      const audit=await pg.query<{ count: number }>("select count(*)::int as count from public.whatsmedi_ai_audit");
      expect(audit.rows[0].count).toBe(5);
      const active=await pg.query<{public_listing_enabled:boolean}>('select public_listing_enabled from public.whatsmedi_provider_activation_profiles');
      expect(active.rows[0].public_listing_enabled).toBe(false);
    } finally {await pg.exec('reset role');}
  },30000);
  it('persists bounded profile details and rejects arbitrary keys in the candidate SQL',async()=>{
    await pg.query("update public.whatsmedi_providers set verification_expires_at=now()+interval '1 day' where id=$1",[provider]);
    await pg.exec('set role service_role');
    try {
      const call=(details:unknown)=>pg.query("select public.whatsmedi_prepare_provider_publication($1::uuid,$2::uuid,$3::uuid,'save',3,'Demo Clinic',$4::jsonb)",[account,owner,provider,JSON.stringify(details)]);
      await expect(call({patient:'private'})).rejects.toThrow(/invalid publication details/i);
      await call({services:'General OPD',fees:'₹500'});
      const saved=await pg.query<{details:unknown;revision:number;state:string}>('select details,revision,state from public.whatsmedi_provider_publication_drafts');
      expect(saved.rows[0]).toEqual({details:{services:'General OPD',fees:'₹500'},revision:4,state:'draft'});
    } finally {await pg.exec('reset role');}
  });
  it('denies direct client table reads and command execution',async()=>{
    for(const role of ['anon','authenticated']){
      await pg.exec('set role '+role);
      try {
        await expect(pg.query('select * from public.whatsmedi_provider_publication_drafts')).rejects.toThrow(/permission denied/i);
        await expect(command(owner,'save',0,'Demo Clinic')).rejects.toThrow(/permission denied/i);
      } finally {await pg.exec('reset role');}
    }
  });
});
