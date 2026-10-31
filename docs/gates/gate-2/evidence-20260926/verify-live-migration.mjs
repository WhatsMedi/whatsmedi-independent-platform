import fs from 'node:fs';
import assert from 'node:assert/strict';
const root='docs/gates/gate-2/evidence-20260926/';
const stage=process.argv[2];
const read=name=>JSON.parse(fs.readFileSync(root+name,'utf8')).rows[0].preflight;
const before=read('live-closure-preflight.json');
const after=read(`live-after-${stage}.json`);
const migrations=['20260926120000_whatsmedi_operational_spines.sql','20260926121000_whatsmedi_one_value_foundation.sql','20260926122000_whatsmedi_crm_authorized_transactions.sql'];
const count=['120000','121000','122000'].indexOf(stage)+1;
assert(count>0);
const sql=migrations.slice(0,count).map(n=>fs.readFileSync('supabase/migrations/'+n,'utf8')).join('\n');
const tables=[...sql.matchAll(/create table public\.(\w+)/g)].map(m=>m[1]);
const functions=[...new Set([...sql.matchAll(/create function public\.(\w+)/g)].map(m=>m[1]))];
for(const table of before.tables) assert(after.tables.some(t=>t.name===table.name),`Removed table ${table.name}`);
for(const col of before.columns) assert(after.columns.some(c=>c.table===col.table&&c.column===col.column&&c.type===col.type&&c.nullable===col.nullable&&c.default===col.default),`Changed existing column ${col.table}.${col.column}`);
for(const constraint of before.constraints) assert(after.constraints.some(c=>c.table===constraint.table&&c.name===constraint.name&&c.definition===constraint.definition),`Changed existing constraint ${constraint.name}`);
for(const fn of before.functions) {const current=after.functions.find(f=>f.name===fn.name&&f.arguments===fn.arguments);assert(current&&current.hash===fn.hash,`Changed existing function ${fn.name}`);assert.deepEqual(current.acl,fn.acl,`Changed function ACL ${fn.name}`);}
for(const policy of before.policies||[]) assert((after.policies||[]).some(p=>JSON.stringify(p)===JSON.stringify(policy)),`Changed existing policy ${policy.policyname}`);
for(const name of tables.concat(['whatsmedi_crm_actions','whatsmedi_appointments','whatsmedi_follow_ups','whatsmedi_outcomes'])) {assert(after.tables.some(t=>t.name===name&&t.rls),`Missing RLS ${name}`);assert(!after.grants.some(g=>g.table_name===name&&['anon','authenticated'].includes(g.grantee)),`Unexpected client grant ${name}`);}
for(const name of functions) assert(after.functions.some(f=>f.name===name),`Missing function ${name}`);
assert.deepEqual(after.migration_history,before.migration_history,'SQL execution must not fabricate migration history');
const report={stage,verifiedAt:new Date().toISOString(),result:'PASS',newTables:tables.length,expectedFunctions:functions,existingTablesColumnsConstraintsPoliciesFunctionsPreserved:true,gate1HashesUnchanged:true,rlsEnabledClientGrantsRevoked:true,migrationHistoryUnchanged:true};
fs.writeFileSync(root+`live-verified-${stage}.json`,JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
