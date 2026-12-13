import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
const sql = readFileSync(resolve(process.cwd(),'docs/wpn/disclosure-stock-persistence-review.md'),'utf8').match(/```sql\r?\n([\s\S]*?)```/)?.[1];
if (!sql) throw new Error('Missing schema candidate');
const account = '10000000-0000-4000-8000-000000000001';
const provider = '20000000-0000-4000-8000-000000000001';
const otherAccount = '10000000-0000-4000-8000-000000000002';
const command = '30000000-0000-4000-8000-000000000001';
const secondCommand = '30000000-0000-4000-8000-000000000002';
let db: PGlite;
beforeEach(async () => {
  db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create table public.whatsmedi_providers(account_id uuid not null,id uuid not null,primary key(account_id,id));
    insert into public.whatsmedi_providers values ('${account}','${provider}');`);
  await db.exec(sql);
});
afterEach(async()=>{if(db) await db.close();});
const insert = (v=1,key=command,owner=account,stock='[]',asOf:string|null=null) =>
  db.query('insert into public.wpn_disclosure_draft_versions(account_id,provider_id,version,command_key,payload_digest,jurisdiction,category,disclosure,stock_rows,stock_observed_at) values ($1,$2,$3,$4,$5,\'IN-UP\',\'retail\',$6::jsonb,$7::jsonb,$8) returning version', [owner,provider,v,key,'a'.repeat(64),'{"legalName":"Fictional pharmacy"}',stock,asOf]);
describe('private versioned persistence candidate',()=>{
  it('stores and reads separate draft versions',async()=>{
    await insert(); await insert(2,secondCommand,account,'[{"brand":"Fictional item","quantity":1}]','2026-01-01T00:00:00Z');
    const r=await db.query('select version,disclosure,stock_rows from public.wpn_disclosure_draft_versions where account_id=$1 and provider_id=$2 order by version',[account,provider]);
    expect(r.rows).toHaveLength(2);
    expect(r.rows[0]).toMatchObject({version:1,stock_rows:[]});
    expect(r.rows[1]).toMatchObject({version:2,stock_rows:[{brand:'Fictional item',quantity:1}]});
  });
  it('rejects wrong account and duplicate version or command',async()=>{
    await expect(insert(1,command,otherAccount)).rejects.toMatchObject({code:'23503'});
    await insert();
    await expect(insert(1,secondCommand)).rejects.toMatchObject({code:'23505'});
    await expect(insert(2,command)).rejects.toMatchObject({code:'23505'});
  });
  it('rejects missing and future stock observation timestamps',async()=>{
    await expect(insert(1,command,account,'[{"brand":"A"}]')).rejects.toMatchObject({code:'23514'});
    await expect(insert(1,command,account,'[{"brand":"A"}]','2999-01-01T00:00:00Z')).rejects.toMatchObject({code:'23514'});
  });
  it('forces RLS and denies all direct application-role table privileges',async()=>{
    const r=await db.query("select relrowsecurity,relforcerowsecurity from pg_class where oid='public.wpn_disclosure_draft_versions'::regclass");
    expect(r.rows[0]).toEqual({relrowsecurity:true,relforcerowsecurity:true});
    for(const role of ['anon','authenticated','service_role']) for(const privilege of ['SELECT','INSERT','UPDATE','DELETE']){
      const result=await db.query('select has_table_privilege($1,$2,$3) as allowed',[role,'public.wpn_disclosure_draft_versions',privilege]);
      expect(result.rows[0]).toEqual({allowed:false});
    }
  });
});
