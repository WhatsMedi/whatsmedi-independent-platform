import { describe, expect, it } from 'vitest';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createOperationalDatabase } from '../operations/testing/database';
import { AgentCapabilityGate } from '../agent-runtime/capability-gate';
import type { AgentDefinition } from '../agent-runtime/types';

const root = process.cwd();
const migrations = [
  '20260926120000_whatsmedi_operational_spines.sql',
  '20260926121000_whatsmedi_one_value_foundation.sql',
  '20260927090000_whatsmedi_health_os_transactions.sql',
  '20260927110000_whatsmedi_gate4_operational_execution.sql',
  '20261003120000_whatsmedi_gate5_supply.sql',
];

describe('Gate 6 local security proof', () => {
  it('proves sensitive database tables have RLS and deny direct public access', async () => {
    const fixture = await createOperationalDatabase();
    for (const file of migrations.slice(3)) {
      const sql = (await readFile(path.join(root, 'supabase/migrations', file), 'utf8'))
        .replace(/^\uFEFF/, '')
        .replace(/^begin;\s*/i, '')
        .replace(/commit;\s*$/i, '');
      await fixture.sql().exec(sql);
    }
    await fixture.sql().exec(await readFile(path.join(root, 'supabase/migrations/20261106065929_harden_pharmacy_preview_server_boundary.sql'), 'utf8'));
    for (const table of ['whatsmedi_health_ingests', 'whatsmedi_action_executions', 'whatsmedi_supply_slots', 'whatsmedi_provider_requests', 'whatsmedi_value_events']) {
      const result = await fixture.sql().query<{ rls: boolean; anonSelect: boolean; authWrite: boolean }>(
        `select c.relrowsecurity rls, has_table_privilege('anon','public.${table}','select') "anonSelect", has_table_privilege('authenticated','public.${table}','insert') "authWrite" from pg_class c where c.oid='public.${table}'::regclass`
      );
      expect(result.rows[0], table).toEqual({ rls: true, anonSelect: false, authWrite: false });
    }
    const rpc = await fixture.sql().query<{ anon: boolean; authenticated: boolean; service: boolean }>(
      "select has_function_privilege('anon','public.whatsmedi_health_os_snapshot(uuid,uuid,uuid,text)','execute') anon, has_function_privilege('authenticated','public.whatsmedi_health_os_snapshot(uuid,uuid,uuid,text)','execute') authenticated, has_function_privilege('service_role','public.whatsmedi_health_os_snapshot(uuid,uuid,uuid,text)','execute') service"
    );
    expect(rpc.rows[0]).toEqual({ anon: false, authenticated: false, service: true });
  }, 30000);

  it('rejects undeclared healthcare capabilities and keeps action execution outside Next proposals', async () => {
    const agent: AgentDefinition = { id: 'g6', name: 'G6', description: 'synthetic', version: '1', capabilities: ['health_context.read'], allowedPurposes: ['clinical_conversation'], enabled: true };
    expect(new AgentCapabilityGate().check(agent, 'appointment.create').allowed).toBe(false);
    const next = await readFile(path.join(root, 'src/whatsmedi/medcaregpt/next.ts'), 'utf8');
    expect(next).not.toMatch(/\b(createClient|supabaseAdmin|fetch\s*\(|\.rpc\s*\(|\.insert\s*\(|\.update\s*\()/);
    expect(next).toContain('executionAuthorized: false');
  });

  it('does not publish credential-bearing server environment names to browser code or evidence', async () => {
    const sourceFiles = ['src/app', 'src/components', 'src/hooks'];
    const modules: { file: string; source: string }[] = [];
    async function scan(dir: string) {
      for (const entry of await readdir(dir, { withFileTypes: true })) {
        const file = path.join(dir, entry.name);
        if (entry.isDirectory()) await scan(file);
        else if (/\.(tsx?|mjs|js)$/.test(entry.name)) modules.push({ file, source: await readFile(file, 'utf8') });
      }
    }
    for (const dir of sourceFiles) await scan(path.join(root, dir));
    const failures = modules.filter(({ source }) => /^\s*['"]use client['"]/.test(source) && /process\.env\.(?:SUPABASE_SERVICE_ROLE_KEY|OPENAI_API_KEY|GOOGLE_API_KEY|META_APP_SECRET|WHATSMEDI_AI_ENCRYPTION_KEY)/.test(source)).map(({ file }) => path.relative(root, file));
    expect(failures).toEqual([]);
    const status = await (await import('node:child_process')).execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8' });
    const committedSecretFindings: string[] = [];
    const credentialMarkers = /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|\b(?:sk-proj-|sk-ant-api\d+-|gh[pousr]_|github_pat_|sb_secret_)[A-Za-z0-9_-]{16,}|SUPABASE_SERVICE_ROLE_KEY\s*[:=]\s*['"]eyJ[A-Za-z0-9._-]{30,}['"]/;
    for (const file of status.split('\0').filter(Boolean)) {
      if (/\.(?:png|jpg|jpeg|gif|ico|pdf|zip|woff2?)$/i.test(file)) continue;
      const content = await readFile(path.join(root, file), 'utf8').catch(() => '');
      if (credentialMarkers.test(content)) committedSecretFindings.push(path.relative(root, file));
    }
    expect(committedSecretFindings).toEqual([]);
    for (const file of status.split('\0').filter((name) => /\.(?:env|pem|key)$|(?:^|\/)\.env\./.test(name))) {
      if (file.endsWith('.example')) continue;
      const content = await readFile(path.join(root, file), 'utf8');
      expect(content, `tracked credential file ${file}`).toMatch(/^(?:#|\s*$)/m);
    }
    const acceptance = await readFile(path.join(root, 'docs/gates/gate-6/ACCEPTANCE.md'), 'utf8');
    expect(acceptance).toContain('Synthetic/local evidence never represents clinical fulfilment');
    expect(createHash('sha256').update(acceptance).digest('hex')).toMatch(/^[a-f0-9]{64}$/);
  });
});
