import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { prepareStockSnapshot, previewFromStockSnapshot, type StockSnapshot } from './stock-disclosure-draft';
import type { WebsiteDraft } from './website-preview';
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

describe('CSV to saved private website draft (synthetic database)',()=>{
  const observedAt='2026-01-01T10:00:00.000Z';
  const now=new Date('2026-01-02T10:00:00.000Z');
  const identity={accountId:account,providerId:provider,slug:'fictional-pharmacy'};
  const profile:WebsiteDraft['profile']={legalName:'Fictional pharmacy',category:'retail',premisesAddress:'Synthetic premises',district:'Gautam Buddha Nagar',pinCode:'201301',jurisdiction:'IN-UP'};
  const disclosure={accountId:account,providerId:provider,profile,licences:[],pharmacist:null};
  it('imports stock, saves normalized rows, reads the same observation back and renders only a private draft',async()=>{
    const snapshot=prepareStockSnapshot({csv:'Brand,Quantity\nFictional A,5\nFictional B,0',category:'retail',observedAt},now);
    await insert(1,command,account,JSON.stringify(snapshot.rows),snapshot.observedAt);
    const result=await db.query<{stock_rows:StockSnapshot['rows'];observed_at:string}>(`select stock_rows,to_char(stock_observed_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as observed_at from public.wpn_disclosure_draft_versions where account_id=$1 and provider_id=$2 and version=1`,[account,provider]);
    expect(result.rows).toHaveLength(1);
    const saved=result.rows[0];
    expect(saved.stock_rows).toEqual(snapshot.rows);
    expect(saved.observed_at).toBe(observedAt);
    const preview=previewFromStockSnapshot(identity,disclosure,{rows:saved.stock_rows,observedAt:saved.observed_at,publicationAuthorized:false});
    expect(preview).toMatchObject({proposedPath:'/p/fictional-pharmacy',previewOnly:true,publicationAuthorized:false});
    expect(preview.html).toContain('Fictional A');
    expect(preview.html).toContain('In stock / उपलब्ध');
    expect(preview.html).toContain('Out of stock / अनुपलब्ध');
    expect(preview.html).toContain(observedAt);
    expect(preview.html).not.toContain('https://');
    expect(()=>previewFromStockSnapshot({...identity,accountId:otherAccount},disclosure,snapshot)).toThrow('TENANT_MISMATCH');
  });
  it('rejects invoice fields, future observations and hospital data until separate price review is integrated',()=>{
    expect(()=>prepareStockSnapshot({csv:'Brand,Quantity,Patient name\nFictional A,5,Private',category:'retail',observedAt},now)).toThrow('STOCK_ONLY_COLUMNS_REQUIRED');
    expect(()=>prepareStockSnapshot({csv:'Brand,Quantity\nFictional A,5',category:'retail',observedAt:'2027-01-01T10:00:00.000Z'},now)).toThrow('INVALID_STOCK_OBSERVATION');
    expect(()=>prepareStockSnapshot({csv:'Brand,Quantity\nFictional A,5',category:'hospital_attached',observedAt},now)).toThrow('HOSPITAL_PRICE_LEDGER_REVIEW_REQUIRED');
  });
});
