import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { randomUUID, randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';
import { dirname, resolve, join, sep } from 'node:path';
import { mkdtemp, writeFile, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { createClient } from '@supabase/supabase-js';
import { assertIsolatedTestTarget } from '../../src/whatsmedi/operations/testing/production-target-guard.ts';

// Local CLI status is consumed in memory. Never serialize credentials or browser storage.
let local;
try { local = JSON.parse(process.env.GATE7_LOCAL_STATUS_JSON ?? ''); } catch { throw new Error('Local status was not valid JSON; output withheld'); }
delete process.env.GATE7_LOCAL_STATUS_JSON;
assert.equal(new URL(local.API_URL).hostname, '127.0.0.1', 'Local API required');
assert.equal(new URL(local.DB_URL).hostname, '127.0.0.1', 'Local database required');
const env = { ...process.env, NEXT_PUBLIC_SUPABASE_URL: local.API_URL,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: local.ANON_KEY, SUPABASE_SERVICE_ROLE_KEY: local.SERVICE_ROLE_KEY,
  DATABASE_URL: local.DB_URL, SUPABASE_DB_URL: local.DB_URL,
  SUPABASE_PROJECT_REF: 'local-gate7', GATE7_ISOLATED_SUPABASE_PROJECT_REF: '',
  NEXT_PUBLIC_SITE_URL: 'http://127.0.0.1:3190', ENCRYPTION_KEY: '0'.repeat(64),
  ENCRYPTION_KEY_PREVIOUS: '1'.repeat(64), META_APP_SECRET: '', REDIS_URL: 'redis://127.0.0.1:16479',
  NEXT_TELEMETRY_DISABLED: '1', WACRM_BRIDGE_KEY_NATIVE_FIXTURE: randomBytes(48).toString('base64url') };
assertIsolatedTestTarget(env);
const require = createRequire(import.meta.url);
const search = [...process.env.PATH.split(';').map(p => dirname(p)), 'C:/Users/pc/.cache/codex-runtimes/codex-primary-runtime/dependencies/node'];
const { chromium } = require(require.resolve('playwright', { paths: search }));
const db = createClient(local.API_URL, local.SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const results = { scope: 'LOCAL_REAL_AUTH_POSTGREST_BROWSER', productionWrites: 0, transport: 'MOCKED', checks: [] };
const pass = label => { results.checks.push({ label, status: 'PASS' }); console.log(`${label}=PASS`); };
let phase = 'LOCAL_FIXTURE_SETUP';
const checked = async (label, task) => { phase = label; await task(); pass(label); };
const sql = (query, user = 'postgres', database = 'postgres') => {
  const r = spawnSync('docker', ['exec', '-i', 'supabase_db_wm-universal-local-20261011', 'psql', '-U', user, '-d', database, '-tA', '-v', 'ON_ERROR_STOP=1'], { input: query, encoding: 'utf8', maxBuffer: 30 * 1024 * 1024 });
  if (r.status !== 0) results.sqlError = r.stderr.includes('must be owner') ? 'OWNERSHIP_REQUIRED' : r.stderr.includes('permission denied') ? 'PERMISSION_DENIED' : 'LOCAL_SQL_ERROR';
  assert.equal(r.status, 0, 'Local SQL operation failed');
  return r.stdout.trim();
};
let app, browser, temp, restoredDatabase, restoredRestContainer;
const contexts = [];
try {
  const tenants = [];
  for (const name of ['a', 'b', 'agent', 'viewer', 'admin']) {
    phase = `LOCAL_AUTH_CREATE_${name.toUpperCase()}`;
    const email = `gate7-${name}@example.invalid`, password = randomBytes(24).toString('base64url');
    const existing = await db.auth.admin.listUsers();
    assert.equal(existing.error, null, 'Local Auth inventory unavailable');
    assert.ok(!existing.data.users.some(user => user.email === email), 'Clean local database required before deterministic fixtures');
    const created = await db.auth.admin.createUser({ email, password, email_confirm: true,
      phone: `910000000${['a', 'b', 'agent', 'viewer', 'admin'].indexOf(name) + 111}`, phone_confirm: true,
      user_metadata: { full_name: `SYNTHETIC Gate7 ${name}` } });
    if (created.error) results.authError = { status: created.error.status, code: created.error.code };
    assert.equal(created.error, null, 'Local synthetic user creation failed');
    const userId = created.data.user.id;
    phase = `LOCAL_PROFILE_${name.toUpperCase()}`;
    const profile = await db.from('profiles').select('account_id,account_role').eq('user_id', userId).single();
    if (profile.error) results.databaseError = { code: profile.error.code };
    assert.equal(profile.error, null, 'Local profile trigger failed');
    tenants.push({ name, email, password, userId, accountId: profile.data.account_id });
  }
  const [a, b, agent, viewer, admin] = tenants;
  assert.notEqual(a.userId, b.userId); assert.notEqual(a.accountId, b.accountId);
  for (const member of [agent, viewer, admin]) {
    const r = await db.from('profiles').update({ account_id: a.accountId, account_role: member.name }).eq('user_id', member.userId);
    assert.equal(r.error, null);
  }
  pass('DISTINCT_REAL_AUTH_PROFILE_ACCOUNTS');
  phase = 'LOCAL_APP_STARTUP';
  app = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'dev', '--hostname', '127.0.0.1', '--port', '3190'], { env, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  // Server output may include request fragments. Consume it without displaying/storing it.
  const startupDiagnostics = chunk => {
    const text = String(chunk);
    if (text.includes('Unable to acquire lock')) results.startupDiagnostic = 'DEV_LOCK';
    if (text.includes('EADDRINUSE')) results.startupDiagnostic = 'LOCAL_PORT_IN_USE';
    if (text.includes('ENOENT')) results.startupDiagnostic = 'MISSING_LOCAL_GENERATED_FILE';
  };
  app.stdout.on('data', startupDiagnostics); app.stderr.on('data', startupDiagnostics);
  const base = 'http://127.0.0.1:3190';
  let ready = false;
  for (let i = 0; i < 90; i++) {
    if (app.exitCode !== null) { results.startupExitCode = app.exitCode; break; }
    try { const r = await fetch(`${base}/login`, {signal: AbortSignal.timeout(5000)}); if (r.ok) { ready = true; break; } } catch {}
    await new Promise(r => setTimeout(r, 1000));
  }
  assert.ok(ready, 'Local app startup failed'); pass('LOCAL_APP_STARTUP');
  const health = await fetch(`${base}/api/health`);
  assert.equal(health.status, 200, 'Local runtime health failed'); pass('LOCAL_RUNTIME_HEALTH');
  phase = 'LOCAL_BROWSER_LAUNCH';
  browser = await chromium.launch({ headless: true, channel: 'chrome' });
  const login = async tenant => {
    const context = await browser.newContext(); contexts.push(context);
    await context.route('**/*', route => {
      const host = new URL(route.request().url()).hostname;
      return ['127.0.0.1', 'localhost'].includes(host) ? route.continue() : route.abort();
    });
    const page = await context.newPage();
    await page.goto(`${base}/login?next=/provider`);
    await page.locator('#email').fill(tenant.email); await page.locator('#password').fill(tenant.password);
    await page.locator('button[type="submit"]').click();
    await page.waitForURL(`${base}/provider`, { timeout: 60000 });
    assert.ok((await context.cookies()).some(c => c.name.includes('auth-token')), 'Real auth cookie missing');
    tenant.context = context; tenant.page = page;
  };
  const request = async (tenant, path, data, expected = 200) => {
    const response = data === undefined ? await tenant.context.request.get(`${base}${path}`, { headers: { Origin: base } }) :
      await tenant.context.request.post(`${base}${path}`, { data, headers: { Origin: base, 'Idempotency-Key': randomUUID() } });
    const body = await response.json();
    if (response.status() !== expected) results.apiFailure = { path: path.split('?')[0], status: response.status(), expected, errorCode: typeof body.error === 'string' ? body.error : 'WITHHELD' };
    assert.equal(response.status(), expected, `Local API status unexpected: ${path}`);
    if (expected === 403) {
      assert.ok(body.error && !body.data, 'Denial must not include a data payload');
      const serialized = JSON.stringify(body);
      for (const id of [a.accountId, b.accountId, a.userId, b.userId]) assert.ok(!serialized.includes(id), 'Denial leaked tenant metadata');
      assert.ok(!serialized.includes('destination'), 'Denial leaked handoff destination');
    }
    return body;
  };
  for (const tenant of [a, b]) {
    phase = `REAL_LOGIN_PROVISION_${tenant.name.toUpperCase()}`;
    await login(tenant); pass(`REAL_LOGIN_COOKIE_${tenant.name.toUpperCase()}`);
    await request(tenant, '/api/provider/provision', { displayName: `SYNTHETIC ${tenant.name}`, organisationName: `SYNTHETIC ${tenant.name}`,
      clinicName: `SYNTHETIC ${tenant.name}`, providerType: tenant.name === 'a' ? 'PHARMACY' : 'DOCTOR', channel: 'web' });
    const workspace = await request(tenant, '/api/provider/experience');
    assert.equal(workspace.data.context.accountId, tenant.accountId);
    assert.ok(!JSON.stringify(workspace).includes((tenant === a ? b : a).accountId), 'Workspace leaked foreign account metadata');
    tenant.providerId = workspace.data.context.providerId;
    pass(`TENANT_${tenant.name.toUpperCase()}_WORKSPACE_RESOLUTION`);
  }
  await checked('BROWSER_FOREIGN_TENANT_CONTEXT_NO_LEAKAGE', async () => {
    await b.page.goto(`${base}/provider?accountId=${a.accountId}`);
    assert.ok(!(await b.page.locator('main').innerText()).includes('SYNTHETIC a'));
    const context = await request(b, '/api/provider/experience');
    assert.equal(context.data.context.accountId, b.accountId);
  });
  await checked('BROWSER_SERVICE_OPERATION', async () => {
    await a.page.goto(`${base}/provider/services`);
    await a.page.locator('input[name="name"]').fill('SYNTHETIC Gate7 service A');
    await a.page.getByRole('button', { name: 'Add clinic service' }).click();
    await a.page.getByRole('status').filter({ hasText: 'Service is available' }).waitFor({ timeout: 30000 });
    const row = await db.from('whatsmedi_services').select('account_id').eq('name', 'SYNTHETIC Gate7 service A').single();
    assert.equal(row.error, null); assert.equal(row.data.account_id, a.accountId);
  });
  const clinic = await db.from('whatsmedi_clinics').select('id').eq('account_id', a.accountId).single();
  assert.equal(clinic.error, null);
  await checked('NATIVE_BRIDGE_GRANT_PRIVATE_QUARANTINE_REPLAY_AND_SCOPE_DENIAL', async () => {
    const person = sql(`select person_id from whatsmedi_wacrm_contact_mappings where account_id='${a.accountId}' limit 1`);
    assert.match(person, /^[a-f0-9-]{36}$/);
    const bindingId = randomUUID();
    sql(`insert into whatsmedi_person_accounts(account_id,person_id) values('${a.accountId}','${person}') on conflict do nothing;
      insert into whatsmedi_person_authorizations(account_id,person_id,actor_type,actor_id,purpose,relationship) values('${a.accountId}','${person}','patient','${a.userId}','medication_action','self');
      update whatsmedi_providers set participation_status='active',participation_reference='SYNTHETIC_NATIVE_PARTICIPATION',professional_verification='verified',verification_reference='SYNTHETIC_NATIVE_CREDENTIAL',verification_actor='${admin.userId}',verification_expires_at=now()+interval '1 day' where id='${a.providerId}';
      insert into wm_bridge_bindings(id,account_id,provider_id,branch_id,issuer,waba_id,phone_number_id,secret_ref,active,review_user_id,review_credential_reference,review_verified_by,review_expires_at) values('${bindingId}','${a.accountId}','${a.providerId}','native-branch','native-fixture','synthetic-waba','synthetic-number','WACRM_BRIDGE_KEY_NATIVE_FIXTURE',true,'${a.userId}','SYNTHETIC_REVIEW_CREDENTIAL','${admin.userId}',now()+interval '1 day');
      insert into wm_bridge_product_rules values('NATIVE_SYNTHETIC_RX','ALLOWED','SYNTHETIC_RULE_SOURCE',now()+interval '1 day',true),('NATIVE_SYNTHETIC_OTC','ALLOWED','SYNTHETIC_RULE_SOURCE',now()+interval '1 day',false);`);
    const grant = await request(a, '/api/v1/whatsmedi/pharmacy/upload-grants', {bindingId}, 201);
    const pdf = Buffer.from('%PDF-1.7\nSYNTHETIC TEST DOCUMENT; NO PATIENT DATA\n%%EOF');
    const multipart = {bindingId,uploadGrant:grant.token,file:{name:'synthetic.pdf',mimeType:'application/pdf',buffer:pdf}};
    const uploaded = await a.context.request.post(`${base}/api/v1/whatsmedi/pharmacy/prescriptions`, {multipart,headers:{Origin:base}});
    assert.equal(uploaded.status(),202,'Native private upload failed');
    const doc = await uploaded.json();assert.equal(doc.status,'QUARANTINED');assert.equal(doc.activationReady,false);
    const stored = await db.from('wm_bridge_documents').select('storage_path,scan_state').eq('id',doc.documentId).single();assert.equal(stored.error,null);assert.equal(stored.data.scan_state,'QUARANTINED');
    const downloaded = await db.storage.from('whatsmedi-bridge-quarantine').download(stored.data.storage_path);assert.equal(downloaded.error,null);assert.equal((await downloaded.data.arrayBuffer()).byteLength,pdf.length);
    const replay = await a.context.request.post(`${base}/api/v1/whatsmedi/pharmacy/prescriptions`,{multipart,headers:{Origin:base}});assert.equal(replay.status(),403);
    await request(b,'/api/v1/whatsmedi/pharmacy/upload-grants',{bindingId},403);
    await request(a,'/api/v1/whatsmedi/pharmacy/requests',{bindingId,items:['NATIVE_SYNTHETIC_RX'],documentIds:[doc.documentId],uploadGrant:grant.token},403);
    const queued = await request(a,'/api/v1/whatsmedi/pharmacy/requests',{bindingId,items:['NATIVE_SYNTHETIC_OTC'],documentIds:[]},202);assert.equal(queued.ok,false);assert.equal(queued.status,'QUEUED');
    const processed = await request(a,'/api/v1/integrations/whatsmedi/worker',{},200);assert.equal(processed.failed,0);assert.equal(processed.processed,1);
    assert.equal(sql(`select status from wm_bridge_outbox where request_id='${queued.requestId}'`),'DONE');
    assert.equal(sql(`select count(*) from contact_notes where account_id='${a.accountId}' and integration_event_key is not null`),'1');
    const publicRead = await fetch(`${local.API_URL}/storage/v1/object/public/whatsmedi-bridge-quarantine/${stored.data.storage_path}`);assert.ok(!publicRead.ok,'Private document exposed publicly');
    const approvals = await a.context.request.post(`${base}/api/v1/whatsmedi/pharmacy/review-approvals`,{data:{requestId:grant.requestId},headers:{Origin:base}});assert.equal(approvals.status(),403,'Real AAL1 session must not approve');
    sql(await readFile('supabase/ci/verify-bridge.sql','utf8'),'supabase_admin');
  });
  for (const [own, foreign] of [[a, b], [b, a]]) {
    await checked(`CROSS_TENANT_APPLICATION_DENIAL_${own.name.toUpperCase()}`, async () => {
      for (const path of ['/api/provider/provision', '/api/provider/experience', '/api/provider/supply']) {
        const body = await request(own, path, { accountId: foreign.accountId, action: 'handoff_create', destination: '/provider' }, 403);
        assert.ok(!JSON.stringify(body).includes(foreign.accountId)); assert.ok(!JSON.stringify(body).includes(`SYNTHETIC ${foreign.name}`));
      }
      const denied = await request(own, `/api/provider/requests?providerId=${foreign.providerId}`, undefined, 403);
      assert.ok(!JSON.stringify(denied).includes(foreign.providerId));
    });
    await checked(`AUTHENTICATED_POSTGREST_BOUNDARY_${own.name.toUpperCase()}`, async () => {
      const client = createClient(local.API_URL, local.ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
      const signed = await client.auth.signInWithPassword({ email: own.email, password: own.password });
      assert.equal(signed.error, null);
      const mine = await client.from('accounts').select('id').eq('id', own.accountId);
      const theirs = await client.from('accounts').select('id').eq('id', foreign.accountId);
      results.rlsDiagnostics = [{ table: 'accounts', scope: 'own', code: mine.error?.code, rows: mine.data?.length },
        { table: 'accounts', scope: 'foreign', code: theirs.error?.code, rows: theirs.data?.length }];
      assert.equal(mine.error, null); assert.equal(mine.data.length, 1);
      assert.equal(theirs.error, null); assert.deepEqual(theirs.data, []);
      for (const table of ['whatsmedi_providers', 'whatsmedi_services', 'whatsmedi_provider_handoffs', 'whatsmedi_operational_commands']) {
        const direct = await client.from(table).select('account_id').eq('account_id', foreign.accountId);
        results.rlsDiagnostics.push({ table, scope: 'foreign', code: direct.error?.code, rows: direct.data?.length });
        assert.ok(direct.error && direct.error.code === '42501', 'Server-mediated table must deny direct access');
        assert.equal(direct.data, null);
      }
      const update = await client.from('accounts').update({ name: 'SYNTHETIC forbidden' }).eq('id', foreign.accountId).select('id');
      results.rlsDiagnostics.push({ table: 'accounts', scope: 'foreign_update', code: update.error?.code, rows: update.data?.length });
      assert.equal(update.error, null); assert.deepEqual(update.data, []);
      const create = await client.from('whatsmedi_services').insert({ account_id: foreign.accountId, name: 'SYNTHETIC direct attack' });
      assert.equal(create.error?.code, '42501'); assert.equal(create.data, null);
      const privileged = await client.rpc('whatsmedi_operate', { p_account: foreign.accountId, p_actor: own.userId,
        p_key: randomUUID(), p_operation: 'service', p_payload: {} });
      assert.equal(privileged.error?.code, '42501'); assert.equal(privileged.data, null);
      await client.auth.signOut({ scope: 'local' });
    });
  }
  await checked('FOREIGN_RESOURCE_CREATE_DENIAL', async () => {
    await request(b, '/api/v1/crm/journeys', { operation: 'service', payload: { providerId: a.providerId, clinicId: clinic.data.id, name: 'SYNTHETIC forbidden service' } }, 403);
    const row = await db.from('whatsmedi_services').select('id').eq('name', 'SYNTHETIC forbidden service');
    assert.equal(row.error, null); assert.deepEqual(row.data, []);
  });
  await checked('EXPIRED_ENTITLEMENT_DENIAL', async () => {
    const before = await db.from('whatsmedi_trial_entitlements').select('starts_at,ends_at').eq('account_id', a.accountId).eq('product', 'digital_clinic').single();
    assert.equal(before.error, null);
    const expire = await db.from('whatsmedi_trial_entitlements').update({ ends_at: new Date(Date.parse(before.data.starts_at) + 1).toISOString() }).eq('account_id', a.accountId).eq('product', 'digital_clinic');
    assert.equal(expire.error, null);
    await request(a, '/api/v1/crm/journeys', { operation: 'service', payload: { providerId: a.providerId, clinicId: clinic.data.id, name: 'SYNTHETIC expired attack' } }, 403);
    const restore = await db.from('whatsmedi_trial_entitlements').update({ ends_at: before.data.ends_at }).eq('account_id', a.accountId).eq('product', 'digital_clinic');
    assert.equal(restore.error, null);
  });
  const handoff = await request(a, '/api/provider/experience', { action: 'handoff_create', destination: '/provider' });
  const token = handoff.data.url.split('#')[1];
  await request(b, '/api/provider/experience', { action: 'handoff_use', token }, 403);
  await a.page.goto(`${base}${handoff.data.url}`);
  await a.page.getByRole('button', { name: 'Open secure workspace' }).click();
  await a.page.waitForURL(`${base}/provider`);
  await request(a, '/api/provider/experience', { action: 'handoff_use', token }, 403);
  pass('REAL_BROWSER_HANDOFF_AND_REPLAY');
  for (const member of [agent, viewer]) {
    phase = `ROLE_DENIAL_${member.name.toUpperCase()}`;
    await login(member);
    await request(member, '/api/provider/experience', { action: 'assign_role', userId: member.userId, role: 'owner' }, 403);
    await request(member, '/api/provider/provision', { displayName: 'SYNTHETIC forbidden', organisationName: 'SYNTHETIC forbidden', clinicName: 'SYNTHETIC forbidden', providerType: 'DOCTOR', channel: 'web' }, 403);
  }
  pass('AGENT_VIEWER_PRIVILEGED_ACTION_DENIAL');
  await checked('ADMIN_WORKSPACE_ALLOWED', async () => {
    await login(admin);
    const context = await request(admin, '/api/provider/experience');
    assert.equal(context.data.context.accountId, a.accountId);
    assert.equal(context.data.context.role, 'admin');
  });
  await checked('MALFORMED_AND_REVOKED_MEMBERSHIP_FAIL_CLOSED', async () => {
    await request(a, '/api/provider/experience', { action: 'unknown' }, 400);
    await request(a, '/api/provider/experience', { action: 'handoff_use', token: 'invalid' }, 403);
    const changed = await db.from('profiles').update({ account_role: 'viewer' }).eq('user_id', admin.userId);
    assert.equal(changed.error, null);
    await request(admin, '/api/provider/experience', undefined, 403);
    const restored = await db.from('profiles').update({ account_role: 'admin' }).eq('user_id', admin.userId);
    assert.equal(restored.error, null);
  });
  const anon = await browser.newContext(); contexts.push(anon);
  await anon.route('**/*', route => ['127.0.0.1','localhost'].includes(new URL(route.request().url()).hostname) ? route.continue() : route.abort());
  const anonymous = await anon.newPage(); await anonymous.goto(`${base}/provider`);
  assert.ok(new URL(anonymous.url()).pathname === '/login');
  assert.ok([401, 307].includes((await anon.request.get(`${base}/api/provider/experience`, { maxRedirects: 0 })).status()));
  pass('ANONYMOUS_PROTECTED_ROUTE_DENIAL');
  const audit = await db.from('whatsmedi_ai_audit').select('account_id,action,metadata').eq('account_id', a.accountId);
  assert.equal(audit.error, null);
  assert.ok(audit.data.some(r => r.action === 'gate2.provider.handoff_use' && r.metadata.actorId === a.userId && r.metadata.decision === 'allowed'));
  assert.ok(audit.data.every(r => r.account_id === a.accountId));
  const events = await db.from('whatsmedi_health_events').select('account_id').eq('account_id', a.accountId).eq('event_type', 'gate2.provision');
  assert.equal(events.error, null); assert.equal(events.data.length, 1);
  pass('DURABLE_AUDIT_EVENT_CANONICAL_ATTRIBUTION');
  temp = await mkdtemp(join(tmpdir(), 'gate7-local-backup-'));
  phase = 'LOCAL_LOGICAL_BACKUP_RESTORE';
  const dump = spawnSync('docker', ['exec', 'supabase_db_wm-universal-local-20261011', 'pg_dump', '-U', 'supabase_admin', '-d', 'postgres'], { encoding: 'utf8', maxBuffer: 30 * 1024 * 1024 });
  results.recoveryStep = 'DUMP';
  assert.equal(dump.status, 0, 'Local recovery dump failed');
  await writeFile(join(temp, 'recovery.sql'), dump.stdout);
  const before = sql('select count(*) from public.whatsmedi_ai_audit;');
  const changed = await db.from('accounts').update({ name: 'SYNTHETIC post-backup alteration' }).eq('id', a.accountId);
  assert.equal(changed.error, null);
  results.recoveryStep = 'RESTORE';
  const suffix = randomUUID().replaceAll('-', '');
  restoredDatabase = `gate7_restore_${suffix}`;
  sql(`create database ${restoredDatabase} template template0;`, 'supabase_admin', 'template1');
  if (dump.stdout.includes('CREATE SCHEMA public;')) sql('drop schema public;', 'supabase_admin', restoredDatabase);
  const restoreStarted = performance.now();
  sql(dump.stdout, 'supabase_admin', restoredDatabase);
  sql(await readFile('supabase/ci/verify-schema.sql', 'utf8'), 'supabase_admin', restoredDatabase);
  sql(await readFile('supabase/ci/verify-bridge.sql', 'utf8'), 'supabase_admin', restoredDatabase);
  assert.equal(sql('select count(*) from public.whatsmedi_ai_audit;', 'supabase_admin', restoredDatabase), before);
  assert.equal(sql('select count(*) from auth.users;', 'supabase_admin', restoredDatabase), '5');
  results.backup = { mechanism: 'native full local pg_dump into fresh database', snapshotBytes: Buffer.byteLength(dump.stdout), restoreMs: performance.now() - restoreStarted, restoredAuthUsers: 5, restoredAuditRows: Number(before), schemaAssertions: 'PASS' };
  // A separate PostgREST process checks the restored database with real user JWTs.
  const inspected = spawnSync('docker', ['inspect', 'supabase_rest_wm-universal-local-20261011'], { encoding: 'utf8' });
  assert.equal(inspected.status, 0);
  const originalRest = JSON.parse(inspected.stdout)[0];
  const network = Object.keys(originalRest.NetworkSettings.Networks)[0];
  assert.equal(network, 'supabase_network_wm-universal-local-20261011');
  const originalUri = originalRest.Config.Env.find(value => value.startsWith('PGRST_DB_URI='));
  const uri = new URL(originalUri.slice('PGRST_DB_URI='.length));
  assert.equal(uri.hostname, 'supabase_db_wm-universal-local-20261011'); uri.pathname = `/${restoredDatabase}`;
  restoredRestContainer = `gate7-restored-${suffix}`;
  const args = ['run', '--detach', '--name', restoredRestContainer, '--network', network, '--publish', '127.0.0.1:64329:3000'];
  for (const value of originalRest.Config.Env.filter(value => value.startsWith('PGRST_') && !value.startsWith('PGRST_DB_URI='))) args.push('--env', value);
  args.push('--env', `PGRST_DB_URI=${uri.href}`, originalRest.Config.Image);
  assert.equal(spawnSync('docker', args, { stdio: 'ignore' }).status, 0, 'Restored local PostgREST startup failed');
  const restoredApi = 'http://127.0.0.1:64329';
  let restoredReady = false;
  for (let i = 0; i < 30; i++) {
    try {
      const ready = await fetch(`${restoredApi}/accounts?select=id&limit=0`, { headers: { apikey: local.SERVICE_ROLE_KEY, Authorization: `Bearer ${local.SERVICE_ROLE_KEY}` } });
      results.restoredRestStatus = ready.status;
      if (ready.status === 200) { restoredReady = true; break; }
      results.restoredRestErrorCode = (await ready.json()).code;
    } catch {}
    await new Promise(r => setTimeout(r, 500));
  }
  assert.ok(restoredReady, 'Restored database readiness not proven');
  for (const [own, foreign] of [[a, b], [b, a]]) {
    const client = createClient(local.API_URL, local.ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
    const signed = await client.auth.signInWithPassword({ email: own.email, password: own.password });
    assert.equal(signed.error, null); assert.equal(signed.data.user.id, own.userId);
    const headers = { apikey: local.ANON_KEY, Authorization: `Bearer ${signed.data.session.access_token}` };
    const mine = await fetch(`${restoredApi}/accounts?select=id&id=eq.${own.accountId}`, { headers });
    const theirs = await fetch(`${restoredApi}/accounts?select=id&id=eq.${foreign.accountId}`, { headers });
    results.restoredJwtStatuses = { own: mine.status, foreign: theirs.status };
    assert.equal(mine.status, 200); assert.equal((await mine.json()).length, 1);
    assert.equal(theirs.status, 200); assert.deepEqual(await theirs.json(), []);
    await client.auth.signOut({ scope: 'local' });
  }
  pass('RESTORED_DATABASE_AUTHENTICATED_POSTGREST_RLS');
  const workerHeaders = { apikey: local.SERVICE_ROLE_KEY, Authorization: `Bearer ${local.SERVICE_ROLE_KEY}`, 'Content-Type': 'application/json' };
  const ownOperation = await fetch(`${restoredApi}/rpc/whatsmedi_operate`, { method: 'POST', headers: workerHeaders,
    body: JSON.stringify({ p_account: a.accountId, p_actor: a.userId, p_key: randomUUID(), p_operation: 'service', p_payload: { providerId: a.providerId, clinicId: clinic.data.id, name: 'SYNTHETIC restored operation' } }) });
  assert.equal(ownOperation.status, 200);
  const foreignOperation = await fetch(`${restoredApi}/rpc/whatsmedi_operate`, { method: 'POST', headers: workerHeaders,
    body: JSON.stringify({ p_account: b.accountId, p_actor: b.userId, p_key: randomUUID(), p_operation: 'service', p_payload: { providerId: a.providerId, clinicId: clinic.data.id, name: 'SYNTHETIC restored foreign attack' } }) });
  assert.equal(foreignOperation.status, 403);
  assert.equal(sql("select count(*) from public.whatsmedi_services where name='SYNTHETIC restored foreign attack';", 'supabase_admin', restoredDatabase), '0');
  pass('RESTORED_DATABASE_B2B_OPERATION_AND_DENIAL');
  const restored = await fetch(`${restoredApi}/accounts?select=name&id=eq.${a.accountId}`, { headers: workerHeaders });
  results.recoveryStep = 'VERIFY';
  assert.equal(restored.status, 200); const restoredName = (await restored.json())[0].name;
  assert.notEqual(restoredName, 'SYNTHETIC post-backup alteration');
  const repairedSource = await db.from('accounts').update({ name: restoredName }).eq('id', a.accountId);
  assert.equal(repairedSource.error, null);
  for (const [own, foreign] of [[a, b], [b, a]]) {
    const workspace = await request(own, '/api/provider/experience');
    assert.equal(workspace.data.context.accountId, own.accountId);
    await request(own, '/api/provider/experience', { accountId: foreign.accountId, action: 'handoff_create', destination: '/provider' }, 403);
  }
  pass('LOCAL_LOGICAL_BACKUP_RESTORE_RECOVERY');
  results.verdict = 'PASS';
} catch (error) {
  results.verdict = 'FAIL';
  // Never print browser traces, request bodies, storage state or raw service errors.
  results.failureType = error?.name ?? 'Error';
  results.failureStage = phase;
  console.error('LOCAL_REAL_B2B_PROOF=FAILED; diagnostics limited to completed checks and exception type');
  process.exitCode = 1;
} finally {
  for (const context of contexts) await context.close().catch(() => {});
  await browser?.close();
  if (app?.pid) spawnSync('taskkill', ['/PID', String(app.pid), '/T', '/F'], { stdio: 'ignore' });
  if (restoredRestContainer) spawnSync('docker', ['rm', '--force', restoredRestContainer], { stdio: 'ignore' });
  if (restoredDatabase) {
    assert.match(restoredDatabase, /^gate7_restore_[a-f0-9]{32}$/);
    sql(`drop database if exists ${restoredDatabase} with (force);`, 'supabase_admin', 'template1');
  }
  if (temp) {
    assert.ok(resolve(temp).startsWith(resolve(tmpdir()) + sep), 'Temporary cleanup must remain inside the OS temp directory');
    await rm(temp, { recursive: true, force: true });
  }
  await writeFile('docs/execution/local-real-auth-browser-recovery.json', JSON.stringify(results, null, 2));
}


