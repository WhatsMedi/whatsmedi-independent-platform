import { importStock } from './stock-import.mjs';
import { parsePharmacyDraft } from './registry-draft';
import { createWebsitePreview, type WebsiteDraft } from './website-preview';
import type { Pharmacy } from '../pharmacy/types';

type Identity = Pick<Pharmacy,'accountId'|'providerId'|'slug'>;
type Disclosure = Omit<WebsiteDraft,'stock'|'stockAsOf'>;
export interface StockSnapshot {
  rows: readonly { medicine: string; availability: 'in_stock' | 'out_of_stock' }[];
  observedAt: string;
  publicationAuthorized: false;
}
/** Draft only. Never accept a client-supplied actor or allocate another identity.
 * The eventual private persistence boundary must independently authorize the actor.
 */
export function prepareStockSnapshot(input: {csv:string; category:WebsiteDraft['profile']['category']; observedAt:string}, now:Date): StockSnapshot {
  if (!Number.isFinite(now.getTime()) || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(input.observedAt)) throw Error('INVALID_STOCK_OBSERVATION');
  const observed=new Date(input.observedAt);
  if(!Number.isFinite(observed.getTime())||observed.toISOString()!==input.observedAt||observed>now) throw Error('INVALID_STOCK_OBSERVATION');
  if(input.category!=='retail') throw Error('HOSPITAL_PRICE_LEDGER_REVIEW_REQUIRED');
  let result: unknown;
  try { result=importStock(input.csv,'RETAIL',{}); }
  catch { throw Error('STOCK_IMPORT_REJECTED'); }
  if(!result||typeof result!=='object') throw Error('INVALID_STOCK_RESULT');
  const parsed=result as {status?:unknown;rows?:unknown;columns?:unknown};
  if(parsed.status!=='DRAFT_REVIEW_REQUIRED'||!Array.isArray(parsed.rows)||!Array.isArray(parsed.columns))throw Error('STOCK_IMPORT_REJECTED');
  // Reject invoice/customer columns rather than quietly ignoring personal data.
  const permitted=new Set(['brand','brand name','item name','product name','medicine name','item','product','generic','generic name','salt','composition','manufacturer','mfr','company','manufacturer name','quantity','qty','closing stock','stock qty','stock quantity','balance qty','availability','stock status','ptr','purchase rate','purchase price','ptc','selling rate','selling price','sale rate','mrp','maximum retail price']);
  if(parsed.columns.some((x:unknown)=>typeof x!=='string'||!permitted.has(x.trim().toLowerCase().replace(/[_-]+/g,' ').replace(/\s+/g,' '))))throw Error('STOCK_ONLY_COLUMNS_REQUIRED');
  // Reject ambiguous duplicate display names before the brand-only projection.
  const seenNames=new Set<string>();
  const rows:StockSnapshot['rows']=parsed.rows.map((v:unknown)=>{
    if(!v||typeof v!=='object')throw Error('INVALID_STOCK_ROW');
    const row=v as {brand?:unknown;availability?:unknown};
    if(typeof row.brand!=='string'||!row.brand.trim()||row.brand.length>200)throw Error('INVALID_MEDICINE_NAME');
    if(row.availability!=='in stock'&&row.availability!=='out of stock')throw Error('INVALID_STOCK_STATUS');
    const key=row.brand.normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
    if(seenNames.has(key))throw Error('STOCK_IMPORT_REJECTED');
    seenNames.add(key);
    return {medicine:row.brand,availability:row.availability==='in stock'?'in_stock':'out_of_stock'};
  });
  return {rows,observedAt:input.observedAt,publicationAuthorized:false};
}
export function previewFromStockSnapshot(identity:Identity, disclosure:Disclosure, snapshot:StockSnapshot) {
  const profile=parsePharmacyDraft(disclosure.profile);
  if(profile.category!=='retail'||snapshot.publicationAuthorized!==false)throw Error('PRIVATE_RETAIL_DRAFT_REQUIRED');
  return createWebsitePreview(identity,{...disclosure,profile,stock:snapshot.rows,stockAsOf:snapshot.observedAt});
}
