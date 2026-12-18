/** Review-only catalog preflight. Run SQL only on an isolated database after
 * installing canonical migrations and BOTH reception candidates there.
 * No rows of patient data are selected and no grants or DDL are issued. */
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const check=(id,kind,object,privilege,role='service_role',expected=true)=>({id,kind,object,privilege,role,expected});
const required=[];
for(const name of ['public.whatsmedi_providers','auth.users','public.profiles','public.whatsmedi_services','public.whatsmedi_provider_service_profiles','public.whatsmedi_staff_roles','public.whatsmedi_provider_requests','public.whatsmedi_supply_slots','public.whatsmedi_reception_delegations','public.whatsmedi_provider_queue_entries']){
 const key=name.replaceAll('.','_');
 // FOR SHARE/UPDATE requires SELECT plus UPDATE on at least one column.
 // SELECT at table level is deliberately conservative for row-type reads.
 required.push(check(key+'_select','table',name,'SELECT'),check(key+'_lock','column',name,'UPDATE'));
}
for(const name of ['public.whatsmedi_operational_commands','public.whatsmedi_provider_queue_entries','public.whatsmedi_reception_delegations']){
 const key=name.replaceAll('.','_');
 if(name.endsWith('commands'))required.push(check(key+'_select','table',name,'SELECT'));
 required.push(check(key+'_insert','table',name,'INSERT'));
 if(!name.endsWith('commands'))required.push(check(key+'_update','table',name,'UPDATE'));
}
required.push(check('audit_insert','table','public.whatsmedi_ai_audit','INSERT'));
for(const schema of ['public','auth'])required.push(check(schema+'_usage','schema',schema,'USAGE'));
const functions={
 consent:'public.whatsmedi_supply_consent(uuid,uuid)',
 provider_outbox:'public.whatsmedi_provider_whatsapp_enqueue(uuid,uuid,uuid,uuid,text,text,jsonb,text,text)',
 authorize:'public.whatsmedi_reception_authorize(uuid,uuid,uuid,uuid,text)',
 manage:'public.whatsmedi_reception_manage(uuid,uuid,uuid,uuid,uuid,text,timestamptz)',
 read:'public.whatsmedi_reception_queue_read(uuid,uuid,uuid,uuid)',
 checkin:'public.whatsmedi_reception_queue_checkin(uuid,uuid,uuid,uuid,uuid,text)',
 transition:'public.whatsmedi_reception_queue_transition(uuid,uuid,uuid,uuid,uuid,text,text)',
};
for(const [key,fn] of Object.entries(functions)){
 required.push(check(key+'_execute','function',fn,'EXECUTE'));
 for(const role of ['anon','authenticated'])required.push(check(key+'_'+role+'_denied','function',fn,'EXECUTE',role,false));
}
for(const role of ['anon','authenticated'])for(const priv of ['SELECT','INSERT','UPDATE','DELETE']){
 const kind=priv==='DELETE'?'table':'column';
 required.push(check('delegation_'+role+'_'+priv.toLowerCase()+'_denied',kind,'public.whatsmedi_reception_delegations',priv,role,false));
}
export const requirements=Object.freeze(required.map(Object.freeze));
const literal=v=>"'"+v.replaceAll("'","''")+"'";
export function buildSql(){
 const rows=requirements.map(r=>`  (${[r.id,r.kind,r.object,r.privilege,r.role].map(literal).join(', ')}, ${r.expected})`).join(',\n');
 return `-- REVIEW ONLY: run on disposable post-migration DB, never production.\n-- ACL preflight is necessary, not sufficient: no RLS or runtime behavior proof.\nBEGIN TRANSACTION READ ONLY;\nWITH requirements(check_id, kind, object_name, privilege_name, role_name, expected) AS (VALUES\n${rows}\n), resolved AS (\n SELECT *, to_regrole(role_name)::oid AS role_oid,\n CASE kind WHEN 'function' THEN to_regprocedure(object_name)::oid\n WHEN 'schema' THEN to_regnamespace(object_name)::oid\n ELSE to_regclass(object_name)::oid END AS object_oid\n FROM requirements\n), observed AS (\n SELECT *, CASE WHEN role_oid IS NULL OR object_oid IS NULL THEN NULL\n WHEN kind='function' THEN has_function_privilege(role_oid,object_oid,privilege_name)\n WHEN kind='schema' THEN has_schema_privilege(role_oid,object_oid,privilege_name)\n WHEN kind='column' THEN has_any_column_privilege(role_oid,object_oid,privilege_name)\n ELSE has_table_privilege(role_oid,object_oid,privilege_name) END AS granted\n FROM resolved\n)\nSELECT jsonb_agg(jsonb_build_object('id',check_id,'expected',expected,'granted',granted) ORDER BY check_id) AS preflight_results\nFROM observed;\nROLLBACK;\n`;
}
/** Strict fail-closed report gate. Inputs must be trusted DB output, not a browser claim. */
export function evaluatePreflight(rows){
 if(!Array.isArray(rows))return {ready:false,reason:'invalid_report'};
 const expected=new Map(requirements.map(r=>[r.id,r.expected]));
 const seen=new Set();const failures=[];
 for(const row of rows){
  if(!row||typeof row!=='object'||Array.isArray(row)||Object.keys(row).sort().join(',')!=='expected,granted,id'||!expected.has(row.id)||seen.has(row.id)||row.expected!==expected.get(row.id)||![true,false,null].includes(row.granted))return {ready:false,reason:'invalid_report'};
  seen.add(row.id);if(row.granted!==row.expected)failures.push({id:row.id,reason:row.granted===null?'missing_dependency':'privilege_mismatch'});
 }
 for(const id of expected.keys())if(!seen.has(id))failures.push({id,reason:'missing_check'});
 return {ready:failures.length===0,checked:seen.size,failures};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 writeFileSync(new URL('beta-db-preflight.sql',import.meta.url),buildSql());
 console.log(`Generated read-only SQL for ${requirements.length} checks.`);
}
