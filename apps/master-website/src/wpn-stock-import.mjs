// Reused from WPN Sprint01 functional demo. Draft only; no publication or stock timestamp mutation.
const aliases = {brand:['brand','brand name','item name','product name','medicine name','item','product'],generic:['generic','generic name','salt','composition'],manufacturer:['manufacturer','mfr','company','manufacturer name'],quantity:['quantity','qty','closing stock','stock qty','stock quantity','balance qty'],availability:['availability','stock status'],ptr:['ptr','purchase rate','purchase price'],ptc:['ptc','selling rate','selling price','sale rate'],mrp:['mrp','maximum retail price']};
export function parseCSV(text) {
  if(typeof text!=='string'||text.length>10_000_000||new TextEncoder().encode(text).byteLength>10_000_000) throw Error('CSV missing or too large');
  text=text.replace(/^\uFEFF/,''); let rows=[], row=[], cell='', quoted=false, closed=false;
  for(let i=0;i<text.length;i++) {const c=text[i]; if(quoted){if(c==='"'){if(text[i+1]==='"'){cell+='"';i++;}else {quoted=false;closed=true;}}else cell+=c;continue;}
    if(c==='"'){if(cell||closed)throw Error('Unexpected quote');quoted=true;continue;}
    if(c===','||c==='\n'||c==='\r'){row.push(cell);cell='';closed=false;if(c!==','){if(c==='\r'&&text[i+1]==='\n')i++;rows.push(row);row=[];}continue;}
    if(closed)throw Error('Unexpected data after quoted field');cell+=c;
  }
  if(quoted)throw Error('Unclosed quoted field');if(cell||row.length||closed){row.push(cell);rows.push(row);}return rows.filter(r=>r.some(x=>x.trim()));
}
const norm=x=>x.trim().toLowerCase().replace(/[_-]+/g,' ').replace(/\s+/g,' ');
const number=x=>{if(!/^\d+(\.\d{1,4})?$/.test(x))throw Error('Invalid numeric value');const n=Number(x);if(!Number.isFinite(n)||n<0||n>Number.MAX_SAFE_INTEGER)throw Error('Invalid numeric value');return n;};
// Strict catalogue review is opt-in; existing draft import behavior remains unchanged.
const identityFields = ['brand','generic','manufacturer','strength','dosageForm','packSize'];
const catalogueAliases = {...aliases,strength:['strength','medicine strength'],dosageForm:['dosage form','form','formulation'],packSize:['pack size','pack','pack description']};
export function importStock(csv, category, override={}) {
  return importRows(csv, category, override, false);
}
export function importCatalogueStock(csv, category, override={}) {
  return importRows(csv, category, override, true);
}
// Batch review requires an explicit observation date; never infer expiry from partial dates.
const batchAliases={...catalogueAliases,batchNumber:['batch number','batch no','batch','lot number','lot'],expiryDate:['expiry date','expiry','expiration date'],gtin:['gtin','barcode','ean','upc']};
function validDate(value) {
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)||value.startsWith('0000'))return false;
  const date=new Date(value+'T00:00:00.000Z');
  return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value;
}
function validGtin(value) {
  if(!/^(?:\d{8}|\d{12}|\d{13}|\d{14})$/.test(value)||/^0+$/.test(value))return false;
  let sum=0;
  for(let i=value.length-2,weight=3;i>=0;i--,weight=4-weight)sum+=Number(value[i])*weight;
  return (10-sum%10)%10===Number(value[value.length-1]);
}
export function importBatchCatalogueStock(csv,category,observedDate,override={}) {
  if(!validDate(observedDate))throw Error('Invalid observation date');
  return importRows(csv,category,override,true,observedDate);
}
function importRows(csv, category, override, catalogue, observedDate) {
  const batch=observedDate!==undefined;
  const columnAliases=batch?batchAliases:catalogue?catalogueAliases:aliases;
  if(!['RETAIL','HOSPITAL_ATTACHED'].includes(category))throw Error('Invalid category');
  if(!override||typeof override!=='object'||Array.isArray(override)||Object.keys(override).some(k=>!Object.hasOwn(columnAliases,k)||typeof override[k]!=='string'))throw Error('Invalid mapping override');
  const [headers,...data]=parseCSV(csv);if(!headers||!data.length)throw Error('No stock rows');if(data.length>10000)throw Error('Too many rows');
  const h=headers.map(norm); if(new Set(h).size!==h.length)throw Error('Duplicate headers');
  const map={};for(const [key,choices] of Object.entries(columnAliases)){const matches=h.map((x,i)=>choices.includes(x)?i:-1).filter(i=>i>=0);if(Object.hasOwn(override,key)){const idx=h.indexOf(norm(override[key]));if(idx<0)throw Error('Mapped column missing: '+key);map[key]=idx;}else if(matches.length>1)throw Error('Ambiguous column: '+key);else map[key]=matches[0]??-1;}
  const required=[...new Set([...(catalogue?identityFields:['brand']),...(batch?['batchNumber','expiryDate']:[]),...(category==='HOSPITAL_ATTACHED'?['manufacturer','generic','ptr','ptc']:[])])];for(const k of required)if(map[k]<0)throw Error('Missing column: '+k);if(map.quantity<0&&map.availability<0)throw Error('Missing stock quantity or availability');
  const selected=Object.values(map).filter(i=>i>=0);if(new Set(selected).size!==selected.length)throw Error('Column mapped twice');if(catalogue&&selected.length!==headers.length)throw Error('Unmapped catalogue column');
  const errors=[], rows=[], seen=new Set(), barcodeOwners=new Map(), productBarcodes=new Map();data.forEach((r,i)=>{try{if(r.length!==h.length)throw Error('Column count mismatch');const get=k=>map[k]<0?'':r[map[k]].trim();let out={};for(const k of batch?[...identityFields,'batchNumber','expiryDate','gtin']:catalogue?identityFields:['brand','generic','manufacturer']){const v=get(k);if(required.includes(k)&&!v)throw Error('Missing '+k);const raw=map[k]<0?'':r[map[k]];if(v.length>250||/[\p{Cc}\p{Cf}]/u.test(raw)||/^[=+\-@]/.test(v.normalize('NFKC').trim()))throw Error('Invalid text: '+k);if(v)out[k]=v;}for(const k of ['quantity','ptr','ptc','mrp']){const v=get(k);if(required.includes(k)&&!v)throw Error('Missing '+k);if(v)out[k]=number(v);}const status=get('availability').toLowerCase().replace(/[-_]/g,' ');if(status&&!['in stock','out of stock'].includes(status))throw Error('Invalid availability');if(out.quantity===undefined&&!status)throw Error('Missing stock value');const inferred=out.quantity===undefined?undefined:out.quantity>0?'in stock':'out of stock';if(status&&inferred&&status!==inferred)throw Error('Quantity/status mismatch');out.availability=status||inferred;if(catalogue){
      // Exact source identity only: never infer strength, convert units or merge therapeutic alternatives.
      const normalize=value=>value.normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
      const productKey=JSON.stringify(identityFields.map(k=>normalize(out[k])));
      let key=productKey;
      if(batch){
        if(!validDate(out.expiryDate))throw Error('Invalid expiry date');
        // Conservative internal hold: stock expiring on the observation date is not eligible.
        // Keep zero-stock historic batches, but reject positive/available expired batches.
        if(out.expiryDate<=observedDate&&out.availability==='in stock')throw Error('Expired or expiring batch requires review');
        key=JSON.stringify([productKey,normalize(out.batchNumber)]);
        if(out.gtin){
          if(!validGtin(out.gtin))throw Error('Invalid GTIN');
          const barcode=out.gtin.padStart(14,'0');
          if(barcodeOwners.has(barcode)&&barcodeOwners.get(barcode)!==productKey)throw Error('GTIN maps to conflicting products');
          if(productBarcodes.has(productKey)&&productBarcodes.get(productKey)!==barcode)throw Error('Conflicting GTIN for product requires review');
          barcodeOwners.set(barcode,productKey);
          productBarcodes.set(productKey,barcode);
        }
      }
      if(seen.has(key))throw Error(batch?'Duplicate batch identity requires review':'Duplicate catalogue identity requires review');
      seen.add(key);
    }rows.push(out);}catch(e){errors.push({row:i+2,message:e.message});}});
  return {status:errors.length?'REJECTED':'DRAFT_REVIEW_REQUIRED',rows:errors.length?[]:rows,errors,columns:headers,publicationAuthorized:false};
}
