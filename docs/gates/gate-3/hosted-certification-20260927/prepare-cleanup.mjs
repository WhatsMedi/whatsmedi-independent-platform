import {readFile,writeFile} from 'node:fs/promises';
const root='docs/gates/gate-3/hosted-certification-20260927/';
const schema=JSON.parse(await readFile(root+'schema-after-hardening.json','utf8')).preflight;
const inventory=JSON.parse(await readFile(root+'inventory.json','utf8'));
const manifest=JSON.parse(await readFile(root+'manifest.json','utf8'));
if(manifest.phase!=='hosted-core-passed'||manifest.actors.some(a=>!a.retired))throw Error('Certification and credential retirement required');
const quote=x=>"'"+String(x).replaceAll("'","''")+"'";
const pk=table=>schema.constraints.find(c=>c.table===table&&c.definition.startsWith('PRIMARY KEY')).definition.match(/\((.*)\)/)[1].split(', ');
const foreign=schema.constraints.flatMap(c=>{const m=c.definition.match(/^FOREIGN KEY \(([^)]+)\) REFERENCES (?:public\.)?(\w+)\(([^)]+)\)/);return m?[{table:c.table,from:m[1].split(', '),target:m[2],to:m[3].split(', ')}]:[];});
const historical=new Set(['whatsmedi_ai_audit','whatsmedi_health_events','whatsmedi_health_ingests','whatsmedi_consent_evidence','whatsmedi_operational_commands','whatsmedi_journey_steps','whatsmedi_value_events']);
const rows=inventory.flatMap(t=>t.rows.map(row=>({table:t.table_name,row,keep:historical.has(t.table_name)?'Immutable history / evidence / replay ledger':t.table_name==='profiles'?'Viewer-only security tombstone':null})));
const matches=(child,parent,f)=>f.from.every((k,i)=>child.row[k]!=null&&child.row[k]===parent.row[f.to[i]]);
let changed=true;while(changed){changed=false;for(const child of rows.filter(r=>r.keep))for(const f of foreign.filter(f=>f.table===child.table))for(const parent of rows.filter(r=>r.table===f.target&&!r.keep)){if(matches(child,parent,f)){parent.keep=`Required anchor for retained ${child.table}`;changed=true;}}}
const pending=rows.filter(r=>!r.keep),ordered=[];
while(pending.length){const index=pending.findIndex(parent=>!pending.some(child=>foreign.some(f=>f.table===child.table&&f.target===parent.table&&matches(child,parent,f))));if(index<0)throw Error('Cleanup reference cycle requires review');ordered.push(pending.splice(index,1)[0]);}
const where=r=>[...new Set([...pk(r.table),...(r.row.account_id?['account_id']:[])])].map(k=>`${k}=${quote(r.row[k])}`).join(' and ');
const statements=['begin;'];
for(const a of manifest.actors)statements.push(`do $guard$ begin if not exists(select 1 from auth.users where id=${quote(a.userId)}::uuid and raw_user_meta_data->>'gate3_run_id'=${quote(manifest.runId)} and banned_until>now()) then raise exception 'Synthetic ownership or retirement mismatch'; end if; end $guard$;`);
for(const r of ordered){
 for(const f of foreign.filter(f=>f.target===r.table)){
  const predicate=f.to.map((k,i)=>`${f.from[i]}=${quote(r.row[k])}`).join(' and ');
  if(f.to.some(k=>r.row[k]===undefined))throw Error('Incomplete reference inventory');
  statements.push(`do $guard$ begin if exists(select 1 from public.${f.table} where ${predicate}) then raise exception 'Unexpected remaining reference during exact synthetic cleanup'; end if; end $guard$;`);
 }
 statements.push(`delete from public.${r.table} where ${where(r)};`);
}
for(const r of rows.filter(r=>r.keep&&['whatsmedi_providers','whatsmedi_services'].includes(r.table)))statements.push(`update public.${r.table} set active=false where ${where(r)};`);
statements.push('commit;');
await writeFile(root+'cleanup.sql',statements.join('\n'));
await writeFile(root+'cleanup-plan.json',JSON.stringify({delete:ordered.map(r=>({table:r.table,key:Object.fromEntries(pk(r.table).map(k=>[k,r.row[k]]))})),retain:rows.filter(r=>r.keep).map(r=>({table:r.table,key:Object.fromEntries(pk(r.table).map(k=>[k,r.row[k]])),reason:r.keep}))},null,2));
manifest.createdPersonIds=inventory.find(t=>t.table_name==='whatsmedi_persons').rows.map(r=>r.id);
manifest.createdObjects=rows.map(r=>({table:r.table,key:Object.fromEntries(pk(r.table).map(k=>[k,r.row[k]]))}));
await writeFile(root+'manifest.json',JSON.stringify(manifest,null,2));
await writeFile(root+'inventory-before-cleanup.json',JSON.stringify(inventory,null,2));
console.log(JSON.stringify({delete:ordered.length,retain:rows.length-ordered.length,deleteTables:[...new Set(ordered.map(r=>r.table))]}));
