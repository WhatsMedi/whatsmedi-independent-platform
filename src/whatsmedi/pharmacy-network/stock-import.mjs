// Reused from WPN Sprint01 functional demo. Draft only; no publication or stock timestamp mutation.
const aliases = {brand:['brand','brand name','item name','product name','medicine name','item','product'],generic:['generic','generic name','salt','composition'],manufacturer:['manufacturer','mfr','company','manufacturer name'],quantity:['quantity','qty','closing stock','stock qty','stock quantity','balance qty'],availability:['availability','stock status'],ptr:['ptr','purchase rate','purchase price'],ptc:['ptc','selling rate','selling price','sale rate'],mrp:['mrp','maximum retail price']};
export function parseCSV(text) {
  if(typeof text!=='string'||text.length>10_000_000) throw Error('CSV missing or too large');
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
function importRows(csv, category, override, catalogue) {
  const columnAliases=catalogue?catalogueAliases:aliases;
  if(!['RETAIL','HOSPITAL_ATTACHED'].includes(category))throw Error('Invalid category');
  if(!override||typeof override!=='object'||Array.isArray(override)||Object.keys(override).some(k=>!Object.hasOwn(columnAliases,k)||typeof override[k]!=='string'))throw Error('Invalid mapping override');
  const [headers,...data]=parseCSV(csv);if(!headers||!data.length)throw Error('No stock rows');if(data.length>10000)throw Error('Too many rows');
  const h=headers.map(norm); if(new Set(h).size!==h.length)throw Error('Duplicate headers');
  const map={};for(const [key,choices] of Object.entries(columnAliases)){const matches=h.map((x,i)=>choices.includes(x)?i:-1).filter(i=>i>=0);if(Object.hasOwn(override,key)){const idx=h.indexOf(norm(override[key]));if(idx<0)throw Error('Mapped column missing: '+key);map[key]=idx;}else if(matches.length>1)throw Error('Ambiguous column: '+key);else map[key]=matches[0]??-1;}
  const required=[...new Set([...(catalogue?identityFields:['brand']),...(category==='HOSPITAL_ATTACHED'?['manufacturer','generic','ptr','ptc']:[])])];for(const k of required)if(map[k]<0)throw Error('Missing column: '+k);if(map.quantity<0&&map.availability<0)throw Error('Missing stock quantity or availability');
  const selected=Object.values(map).filter(i=>i>=0);if(new Set(selected).size!==selected.length)throw Error('Column mapped twice');if(catalogue&&selected.length!==headers.length)throw Error('Unmapped catalogue column');
  const errors=[], rows=[], seen=new Set();data.forEach((r,i)=>{try{if(r.length!==h.length)throw Error('Column count mismatch');const get=k=>map[k]<0?'':r[map[k]].trim();let out={};for(const k of catalogue?identityFields:['brand','generic','manufacturer']){const v=get(k);if(required.includes(k)&&!v)throw Error('Missing '+k);if(v.length>250||/[\u0000-\u001f\u007f]/.test(v))throw Error('Invalid text: '+k);if(v)out[k]=v;}for(const k of ['quantity','ptr','ptc','mrp']){const v=get(k);if(required.includes(k)&&!v)throw Error('Missing '+k);if(v)out[k]=number(v);}const status=get('availability').toLowerCase().replace(/[-_]/g,' ');if(status&&!['in stock','out of stock'].includes(status))throw Error('Invalid availability');if(out.quantity===undefined&&!status)throw Error('Missing stock value');const inferred=out.quantity===undefined?undefined:out.quantity>0?'in stock':'out of stock';if(status&&inferred&&status!==inferred)throw Error('Quantity/status mismatch');out.availability=status||inferred;if(catalogue){
      // Exact source identity only: never infer strength, convert units or merge therapeutic alternatives.
      const key=JSON.stringify(identityFields.map(k=>out[k].normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase()));
      if(seen.has(key))throw Error('Duplicate catalogue identity requires review');
      seen.add(key);
    }rows.push(out);}catch(e){errors.push({row:i+2,message:e.message});}});
  return {status:errors.length?'REJECTED':'DRAFT_REVIEW_REQUIRED',rows:errors.length?[]:rows,errors,columns:headers,publicationAuthorized:false};
}
