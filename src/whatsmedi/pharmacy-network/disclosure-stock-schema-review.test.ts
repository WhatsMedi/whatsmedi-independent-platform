import { parseSavedDisclosureReceipt, filterSavedStock, draftReadiness } from './saved-disclosure-view';
import { SupabasePrivateDisclosureRepository } from './supabase-private-disclosure-repository';
import { createPrivateDisclosureHandlers } from './private-disclosure-http';
import { PrivateDisclosureRepository } from './private-disclosure-repository';
import { authorizeAccountAccess } from '../operations/account-authorization';
import type { SqlExecutor } from '../health-os/canonical-hyperlocal-repository';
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
  it('rejects ambiguous duplicate projected names, including differing stock and manufacturer',()=>{
    for(const csv of ['Brand,Quantity\nFictional A,5\nfictional   a,0','Brand,Manufacturer,Quantity\nFictional A,Maker One,5\nFictional A,Maker Two,1','Brand,Quantity\nＦictional A,5\nFictional A,0']) {
      expect(()=>prepareStockSnapshot({csv,category:'retail',observedAt},now)).toThrow('STOCK_IMPORT_REJECTED');
    }
  });
  it('maps parser exceptions to the existing invalid stock contract and retains distinct labels',()=>{
    for(const csv of ['Brand,Quantity\n"bad','Brand,Item,Quantity\nA,B,1','Brand\nA']) {
      expect(()=>prepareStockSnapshot({csv,category:'retail',observedAt},now)).toThrow('STOCK_IMPORT_REJECTED');
    }
    const snapshot=prepareStockSnapshot({csv:'Brand,Quantity\nFictional A 10 mg,1\nFictional A 20 mg,0',category:'retail',observedAt},now);
    expect(snapshot.rows).toEqual([{medicine:'Fictional A 10 mg',availability:'in_stock'},{medicine:'Fictional A 20 mg',availability:'out_of_stock'}]);
    expect(snapshot.publicationAuthorized).toBe(false);
  });
  it('rejects invoice fields, future observations and hospital data until separate price review is integrated',()=>{
    expect(()=>prepareStockSnapshot({csv:'Brand,Quantity,Patient name\nFictional A,5,Private',category:'retail',observedAt},now)).toThrow('STOCK_ONLY_COLUMNS_REQUIRED');
    expect(()=>prepareStockSnapshot({csv:'Brand,Quantity\nFictional A,5',category:'retail',observedAt:'2027-01-01T10:00:00.000Z'},now)).toThrow('INVALID_STOCK_OBSERVATION');
    expect(()=>prepareStockSnapshot({csv:'Brand,Quantity\nFictional A,5',category:'hospital_attached',observedAt},now)).toThrow('HOSPITAL_PRICE_LEDGER_REVIEW_REQUIRED');
  });
});


describe('private disclosure repository transaction contract',()=>{
  const owner='40000000-0000-4000-8000-000000000001';
  const outsider='40000000-0000-4000-8000-000000000002';
  const now=new Date('2026-01-02T10:00:00.000Z');
  const input={profile:{legalName:'Fictional pharmacy',category:'retail',premisesAddress:'Synthetic premises',district:'Gautam Buddha Nagar',pinCode:'201301',jurisdiction:'IN-UP'},csv:'Brand,Quantity\nFictional A,5',observedAt:'2026-01-01T10:00:00.000Z',commandKey:command,expectedVersion:0};
  beforeEach(async()=>{
    await db.exec(`alter table public.whatsmedi_providers add column user_id uuid;
      update public.whatsmedi_providers set user_id='${owner}';
      create table public.profiles(user_id uuid primary key,account_id uuid,account_role text);
      insert into public.profiles values ('${owner}','${account}','owner'),('${outsider}','${otherAccount}','owner');
      create table public.whatsmedi_provider_activation_profiles(account_id uuid,provider_id uuid,provider_type text,lifecycle_state text,public_listing_enabled boolean,regulated_services_enabled boolean);
      insert into public.whatsmedi_provider_activation_profiles values ('${account}','${provider}','PHARMACY','pending_review',false,false);`);
  });
  async function actor(userId=owner,accountId=account){
    const client={from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:{account_id:accountId,account_role:'owner'},error:null})})})})} as unknown as import('@supabase/supabase-js').SupabaseClient;
    return authorizeAccountAccess(client,{userId,minimumRole:'owner'});
  }
  function repository(){
    const executor:SqlExecutor={
      query:async<T>(statement:string,params?:readonly unknown[])=>db.query<T>(statement,[...(params??[])]),
      transaction:async fn=>db.transaction(async tx=>fn({query:async<T>(statement:string,params?:readonly unknown[])=>tx.query<T>(statement,[...(params??[])])}))
    };
    return new PrivateDisclosureRepository(executor);
  }
  it('saves, reloads, replays identical commands and rejects changed or stale commands',async()=>{
    const auth=await actor(),repo=repository();
    const first=await repo.save(auth,input,now);
    expect(first).toMatchObject({version:1,replayed:false,publicationAuthorized:false,stock:[{medicine:'Fictional A',availability:'in_stock'}],observedAt:input.observedAt});
    expect(await repo.latest(auth)).toMatchObject({id:first.id,version:1,publicationAuthorized:false});
    expect(await repo.save(auth,input,now)).toMatchObject({id:first.id,version:1,replayed:true});
    await expect(repo.save(auth,{...input,csv:'Brand,Quantity\nFictional A,0'},now)).rejects.toThrow('COMMAND_CONFLICT');
    await expect(repo.save(auth,{...input,commandKey:secondCommand},now)).rejects.toThrow('STALE_VERSION');
    expect(await repo.save(auth,{...input,commandKey:secondCommand,expectedVersion:1},now)).toMatchObject({version:2,replayed:false});
  });
  it('denies foreign owners, forged authority, and paused providers',async()=>{
    const repo=repository(),auth=await actor();
    await expect(repo.latest(await actor(outsider,otherAccount))).rejects.toThrow('OWNED_PHARMACY_REQUIRED');
    await expect(repo.save({...auth},input,now)).rejects.toThrow('OWNER_AUTHORIZATION_REQUIRED');
    await db.exec("update public.whatsmedi_provider_activation_profiles set lifecycle_state='paused'");
    await expect(repo.save(auth,input,now)).rejects.toThrow('OWNED_PHARMACY_REQUIRED');
  });

  it('guards the HTTP save/readback path and rejects caller authority, replay conflict and cross-origin writes',async()=>{
    const auth=await actor(), repo=repository(), origin='https://wpn.example.invalid';
    const handlers=createPrivateDisclosureHandlers({enabled:true,trustedOrigin:origin,authorizeOwner:async()=>auth,repository:repo,now:()=>now});
    const post=(body:unknown,source=origin)=>new Request(origin+'/private-drafts',{method:'POST',headers:{origin:source,'content-type':'application/json'},body:JSON.stringify(body)});
    expect((await handlers.POST(post(input,'https://other.invalid'))).status).toBe(403);
    expect((await handlers.POST(post({...input,accountId:otherAccount}))).status).toBe(400);
    expect((await handlers.POST(post({...input,publicationAuthorized:true}))).status).toBe(400);
    const created=await handlers.POST(post(input));
    expect(created.status).toBe(201);
    expect(created.headers.get('cache-control')).toBe('private, no-store');
    const receipt=await created.json();
    expect(receipt).toMatchObject({draft:{version:1,replayed:false},publicationAuthorized:false});
    const readback=await handlers.GET();
    expect(readback.status).toBe(200);
    expect(await readback.json()).toMatchObject({draft:{id:receipt.draft.id,stock:[{medicine:'Fictional A',availability:'in_stock'}]},publicationAuthorized:false});
    expect((await handlers.POST(post(input))).status).toBe(200);
    expect((await handlers.POST(post({...input,csv:'Brand,Quantity\nFictional A,0'}))).status).toBe(409);
    const foreign=createPrivateDisclosureHandlers({enabled:true,trustedOrigin:origin,authorizeOwner:()=>actor(outsider,otherAccount),repository:repo});
    expect((await foreign.GET()).status).toBe(403);
    const disabled=createPrivateDisclosureHandlers({enabled:false,trustedOrigin:origin,authorizeOwner:async()=>{throw Error('must not authenticate');},repository:repo});
    expect((await disabled.GET()).status).toBe(503);
    expect((await disabled.POST(post(input))).status).toBe(503);
    const badContent=new Request(origin+'/private-drafts',{method:'POST',headers:{origin,'content-type':'text/plain'},body:'abc'});
    expect((await handlers.POST(badContent)).status).toBe(415);
    expect((await handlers.POST(post({...input,csv:'x'.repeat(1024*1024)}))).status).toBe(413);
  });

  it('runs the hosted RPC candidate against the same isolated ownership and schema fixture',async()=>{
    const rpcSql=readFileSync(resolve(process.cwd(),'docs/wpn/private-disclosure-rpc-candidate.sql'),'utf8');
    const grantStart=rpcSql.indexOf('grant select, insert on public.wpn_disclosure_draft_versions');
    expect(grantStart).toBeGreaterThan(0);
    await db.exec(rpcSql.slice(grantStart));
    await db.exec('grant select,update on public.whatsmedi_providers, public.whatsmedi_provider_activation_profiles, public.profiles to service_role; alter role service_role bypassrls;');
    const auth=await actor();
    const client={rpc:async(name:string,params:Record<string,unknown>)=>{
      const names=['p_account','p_actor','p_action','p_command','p_expected','p_digest','p_profile','p_stock','p_observed'];
      const args=names.map(k=>params[k]??null);
      try {
        const result=await db.query<{value:unknown}>('select public.'+name+'($1,$2,$3,$4,$5,$6,$7,$8,$9) value',args);
        return {data:result.rows[0].value,error:null};
      }catch(error){
        const e=error as {code?:string;message?:string};
        return {data:null,error:{code:e.code,message:e.message}};
      }
    }} as unknown as import('@supabase/supabase-js').SupabaseClient;
    const repo=new SupabasePrivateDisclosureRepository(client);
    for(const role of ['anon','authenticated']){
      const result=await db.query<{allowed:boolean}>("select has_function_privilege($1,'public.wpn_private_disclosure_v1(uuid,uuid,text,uuid,integer,text,jsonb,jsonb,timestamp with time zone)','EXECUTE') allowed",[role]);
      expect(result.rows[0].allowed).toBe(false);
    }
    const foreign=await actor(outsider,otherAccount);
    await db.exec('set role service_role');
    try{
      expect(await repo.latest(auth)).toBeNull();
      const first=await repo.save(auth,input,now);
      expect(first).toMatchObject({version:1,replayed:false,publicationAuthorized:false});
      expect(await repo.latest(auth)).toMatchObject({id:first.id,stock:[{medicine:'Fictional A',availability:'in_stock'}],observedAt:input.observedAt});
      const readback=parseSavedDisclosureReceipt(await repo.latest(auth));
      expect(readback).toMatchObject({id:first.id,version:1,publicationAuthorized:false,disclosure:input.profile});
      expect(filterSavedStock(readback.stock,'fictional','in_stock')).toEqual([{medicine:'Fictional A',availability:'in_stock'}]);
      expect(filterSavedStock(readback.stock,'fictional','out_of_stock')).toEqual([]);
      expect(draftReadiness(readback,now)).toMatchObject({profile:'draft_saved',stock:'draft_saved',licence:'not_verified',pharmacist:'not_verified',website:'not_published',qr:'not_issued',publicationAuthorized:false});
      expect(draftReadiness(readback,new Date('2026-01-08T10:00:00.000Z')).stock).toBe('review_required');
      expect(()=>parseSavedDisclosureReceipt({...readback,publicationAuthorized:true})).toThrow('Invalid response');
      expect(()=>parseSavedDisclosureReceipt({...readback,stock:[{medicine:'Fictional A',availability:'in_stock',patient:'must reject'}]})).toThrow('Invalid stock response');
      for(const observedAt of ['2026-01-01','2026-02-30T10:00:00.000Z','2026-01-01T10:00:00+00:00']){
        expect(()=>parseSavedDisclosureReceipt({...readback,observedAt})).toThrow('Invalid response');
      }
      for(const medicine of ['fictional   a','Ｆictional A','Fictional A']){
        expect(()=>parseSavedDisclosureReceipt({...readback,stock:[{medicine:'Fictional A',availability:'in_stock'},{medicine,availability:'out_of_stock'}]})).toThrow('Invalid stock response');
      }
      expect(()=>parseSavedDisclosureReceipt({...readback,stock:[{medicine:'Fictional\u0000A',availability:'in_stock'}]})).toThrow('Invalid stock response');
      expect(parseSavedDisclosureReceipt({...readback,stock:[{medicine:'Fictional A 10 mg',availability:'in_stock'},{medicine:'Fictional A 20 mg',availability:'out_of_stock'}]}).stock).toHaveLength(2);
      expect(await repo.save(auth,input,now)).toMatchObject({id:first.id,replayed:true});
      await expect(repo.save(auth,{...input,expectedVersion:1},now)).rejects.toThrow('COMMAND_CONFLICT');
      await expect(repo.save(auth,{...input,commandKey:secondCommand},now)).rejects.toThrow('STALE_VERSION');
      await expect(repo.latest(foreign)).rejects.toThrow('OWNED_PHARMACY_REQUIRED');
    }finally{await db.exec('reset role');}
    // Two eligible provider identities for the same actor must never pick
    // an arbitrary pharmacy or leak its stock. Both adapters must deny.
    const ambiguousProvider='20000000-0000-4000-8000-000000000002';
    await db.query('insert into public.whatsmedi_providers(account_id,id,user_id) values ($1,$2,$3)',[account,ambiguousProvider,owner]);
    await db.query("insert into public.whatsmedi_provider_activation_profiles values ($1,$2,'PHARMACY','pending_review',false,false)",[account,ambiguousProvider]);
    await expect(repository().latest(auth)).rejects.toThrow('OWNED_PHARMACY_REQUIRED');
    await db.exec('set role service_role');
    try {
      await expect(repo.latest(auth)).rejects.toThrow('OWNED_PHARMACY_REQUIRED');
      await expect(repo.save(auth,{...input,commandKey:secondCommand,expectedVersion:1},now)).rejects.toThrow('OWNED_PHARMACY_REQUIRED');
    } finally { await db.exec('reset role'); }
    const count=await db.query<{n:number}>('select count(*)::int n from public.wpn_disclosure_draft_versions');
    expect(count.rows[0].n).toBe(1);
  });
});
