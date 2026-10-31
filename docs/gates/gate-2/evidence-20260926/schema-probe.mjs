import nextEnv from '@next/env';
import { createClient } from '@supabase/supabase-js';
import { writeFile } from 'node:fs/promises';
nextEnv.loadEnvConfig(process.cwd());
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error('Configured database is required');
const response = await fetch(`${url}/rest/v1/`, { headers: { apikey: key, Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(15000) });
if (!response.ok) throw new Error(`Schema request failed: HTTP ${response.status}`);
const schema = await response.json();
const tables = Object.fromEntries(Object.entries(schema.definitions ?? {}).map(([name, def]) => [name, {
  columns: Object.keys(def.properties ?? {}), required: def.required ?? [],
}]));
const db = createClient(url, key, { auth: { persistSession: false } });
const history = await db.schema('supabase_migrations').from('schema_migrations').select('version,name').order('version');
const report = {
  capturedAt: new Date().toISOString(), readOnly: true, tables,
  rpcPaths: Object.keys(schema.paths ?? {}).filter(p => p.startsWith('/rpc/')),
  migrationHistory: history.error ? { available: false, code: history.error.code, message: history.error.message } : { available: true, rows: history.data },
};
await writeFile('docs/gates/gate-2/evidence-20260926/live-schema.json', JSON.stringify(report, null, 2));
console.log(JSON.stringify({ tableCount: Object.keys(tables).length, accountColumns: tables.accounts?.columns,
  domainTables: Object.keys(tables).filter(n => /whatsmedi|patient|provider|clinic|journey|consent|entitlement|organisation|organization/.test(n)),
  gate1RPCs: report.rpcPaths.filter(n => /whatsmedi_action/.test(n)), migrationHistory: report.migrationHistory }, null, 2));
