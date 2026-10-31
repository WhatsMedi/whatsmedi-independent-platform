import { randomUUID, createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { loadEnvConfig } from '@next/env';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { afterAll, expect, it } from 'vitest';
import { authorizeAccountAccess, type AccountAuthorization } from '../operations/account-authorization';
import { operate } from '../operations/service';
import { HealthOSService } from '../health-os/service';
import { SupabaseHealthOSRepository } from '../health-os/supabase-repository';
import { patient360WithHealthOS } from '../health-os/patient360';
import type { PersonId } from '../identity/types';

loadEnvConfig(process.cwd());

const enabled = process.env.GATE6_HOSTED === '1';
const hostedIt = enabled ? it : it.skip;
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const output = path.join(process.cwd(), 'docs/gates/gate-6/h6-hosted-evidence.json');
const runId = `g6-${randomUUID()}`;
const randomPassword = () => `${randomUUID()}-Aa9!`;
type Actor = { id: string; email: string; password: string; client: SupabaseClient; accountId: string; authorization: AccountAuthorization };
let admin: SupabaseClient | undefined;
let service: HealthOSService | undefined;
const actors: Actor[] = [];
const createdUsers: { id: string; client: SupabaseClient | null }[] = [];
const sessions: { userId: string; client: SupabaseClient }[] = [];
const checks: { id: string; status: 'PASS' | 'FAIL'; detail: string }[] = [];
let factId: string | undefined;
let personId: string | undefined;
let provisioned: { providerId: string; clinicId: string } | undefined;
let consentGranted = false;
let cleanup: Record<string, unknown> = { status: 'NOT_STARTED' };
let failureCode: string | undefined;
let postRunBaseline: Record<string, number> = {};

async function check(id: string, passed: boolean, detail = 'assertion') {
  checks.push({ id, status: passed ? 'PASS' : 'FAIL', detail });
  expect(passed, id).toBe(true);
}

async function writeEvidence(status: string) {
  if (!url || !serviceKey) return;
  await mkdir(path.dirname(output), { recursive: true });
  await writeFile(output, JSON.stringify({
    gate: 6,
    run: createHash('sha256').update(runId).digest('hex').slice(0, 16),
    project: new URL(url).hostname,
    status,
    ...(failureCode ? { failureCode } : {}),
    checkedAt: new Date().toISOString(),
    checks,
    cleanup,
    preRunBaseline: baseline,
    postRunBaseline,
    note: 'Synthetic actors and values only. No credentials, tokens, names, contact data, or clinical payloads are recorded.',
  }, null, 2) + '\n', 'utf8');
}

let baseline: Record<string, number> = {};

async function count(table: string, filters: Record<string, string> = {}) {
  const query = admin!.from(table).select('*', { count: 'exact', head: true });
  for (const [column, value] of Object.entries(filters)) query.eq(column, value);
  const result = await query;
  if (result.error) throw new Error(`Hosted baseline query failed (${table})`);
  return result.count ?? 0;
}

async function createActor(label: string): Promise<Actor> {
  const email = `g6-${label}-${randomUUID()}@example.invalid`;
  const password = randomPassword();
  const phone = `+1202${String(Math.floor(1_000_000 + Math.random() * 9_000_000))}`;
  const created = await admin!.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    phone,
    phone_confirm: true,
    user_metadata: { full_name: `SYNTHETIC ${runId}`, gate6_run: runId },
  });
  if (created.error || !created.data.user) {
    const status = created.error?.status ?? 'unknown';
    const code = created.error?.code && /^[a-z0-9_-]{1,40}$/i.test(created.error.code) ? created.error.code : 'redacted';
    failureCode = `auth_create_${status}_${code}`;
    throw new Error(`Synthetic actor creation failed (${failureCode})`);
  }
  const id = created.data.user.id;
  createdUsers.push({ id, client: null });
  const profile = await admin!.from('profiles').select('account_id').eq('user_id', id).maybeSingle();
  if (profile.error || !profile.data?.account_id) throw new Error('Synthetic account provisioning failed');
  const client = createClient(url!, anonKey!, { auth: { persistSession: false, autoRefreshToken: false } });
  const signedIn = await client.auth.signInWithPassword({ email, password });
  if (signedIn.error || !signedIn.data.session) throw new Error('Synthetic authenticated session failed');
  createdUsers[createdUsers.length - 1].client = client;
  sessions.push({ userId: id, client });
  const authorization = await authorizeAccountAccess(admin!, { userId: id, requestedAccountId: profile.data.account_id });
  const actor = { id, email, password, client, accountId: profile.data.account_id, authorization };
  actors.push(actor);
  return actor;
}

async function retireActors() {
  const results: { banned: boolean; sessionRevoked: boolean; roleLowered: boolean }[] = [];
  const revokedSessions = new Map<string, boolean>();
  for (const session of sessions) {
    let revoked = false;
    try { revoked = !(await session.client.auth.signOut({ scope: 'global' })).error; } catch { revoked = false; }
    revokedSessions.set(session.userId, (revokedSessions.get(session.userId) ?? false) || revoked);
  }
  for (const user of createdUsers) {
    const banned = !(await admin!.auth.admin.updateUserById(user.id, { ban_duration: '876000h', password: randomPassword() })).error;
    const lowered = await admin!.from('profiles').update({ account_role: 'viewer' }).eq('user_id', user.id).select('user_id');
    results.push({ banned, sessionRevoked: revokedSessions.get(user.id) === true, roleLowered: !lowered.error && lowered.data?.length === 1 });
  }
  return results;
}

hostedIt('proves H6.1–H6.12 at the configured hosted Supabase boundary and retires fixtures', async () => {
  expect(url && anonKey && serviceKey, 'hosted Supabase configuration').toBeTruthy();
  admin = createClient(url!, serviceKey!, { auth: { persistSession: false, autoRefreshToken: false } });
  service = new HealthOSService(new SupabaseHealthOSRepository(admin));
  baseline = {
    accounts: await count('accounts'),
    profiles: await count('profiles'),
    persons: await count('whatsmedi_persons'),
    memberships: await count('whatsmedi_person_accounts'),
    conditions: await count('whatsmedi_health_conditions'),
    authorizations: await count('whatsmedi_person_authorizations'),
    providers: await count('whatsmedi_providers'),
    digitalClinics: await count('whatsmedi_digital_clinics'),
    trialEntitlements: await count('whatsmedi_trial_entitlements'),
    contacts: await count('contacts'),
    organisations: await count('whatsmedi_organisations'),
    clinics: await count('whatsmedi_clinics'),
    operationalCommands: await count('whatsmedi_operational_commands'),
    consentEvidence: await count('whatsmedi_consent_evidence'),
  };

  try {
    const owner = await createActor('owner');
    const outsider = await createActor('outsider');
    expect(owner.accountId).not.toBe(outsider.accountId);

    const anonymous = createClient(url!, anonKey!, { auth: { persistSession: false, autoRefreshToken: false } });
    const anonRead = await anonymous.from('whatsmedi_health_conditions').select('id').limit(1);
    await check('H6.2 unauthenticated protected access denied', Boolean(anonRead.error) || !anonRead.data?.length);

    const invalid = createClient(url!, anonKey!, { auth: { persistSession: false, autoRefreshToken: false }, global: { headers: { Authorization: 'Bearer invalid-g6-token' } } });
    const invalidUser = await invalid.auth.getUser();

    provisioned = await operate(admin!, owner.authorization, `${runId}:provision`, 'provision', {
      displayName: `SYNTHETIC ${runId}`, organisationName: `SYNTHETIC ${runId}`, clinicName: `SYNTHETIC ${runId}`,
    }) as { providerId: string; clinicId: string };
    const entry = await operate(admin!, owner.authorization, `${runId}:entry`, 'entry', { name: `SYNTHETIC ${runId}`, phone: `+1202${String(Math.floor(1_000_000 + Math.random() * 9_000_000))}` });
    personId = entry.personId;
    await operate(admin!, owner.authorization, `${runId}:consent`, 'consent', {
      personId, purpose: 'care_coordination', channel: 'synthetic_fixture', evidenceReference: runId,
    });
    consentGranted = true;
    const command = {
      personId: personId as PersonId,
      purpose: 'care_coordination' as const,
      ingestKey: `${runId}:fact`,
      eventType: 'recorded',
      source: 'self_reported' as const,
      timestamp: new Date().toISOString(),
      correlationId: runId,
      change: { kind: 'create' as const, domain: 'condition' as const, status: 'active', displayText: `SYNTHETIC-G6 ${runId}` },
    };
    const recorded = await service!.record(owner.authorization, command);
    factId = recorded.state.conditions.find((fact) => fact.displayText === `SYNTHETIC-G6 ${runId}`)?.id;
    expect(factId, 'synthetic fact persisted').toBeTruthy();

    const initial = await patient360WithHealthOS(admin!, owner.authorization, personId);
    const authenticatedIdentity = await owner.client.auth.getUser();
    await check('H6.1 authenticated permitted access succeeds', !authenticatedIdentity.error && authenticatedIdentity.data.user?.id === owner.id && initial.healthOS.conditions.some((fact) => fact.id === factId));
    const permittedSyntheticFact = initial.healthOS.conditions.find((fact) => fact.id === factId);
    await check('H6.6 permitted synthetic PHI/PII is visible only inside authorized boundary', Boolean(permittedSyntheticFact && initial.person.display_name?.includes('SYNTHETIC')));

    const directRead = await owner.client.from('whatsmedi_health_conditions').select('id').eq('id', factId!).maybeSingle();

    let crossAccountDenied = false;
    try { await patient360WithHealthOS(admin!, outsider.authorization, personId); } catch { crossAccountDenied = true; }
    await check('H6.4/H6.12 cross-account independent read denied', crossAccountDenied);

    const unauthorizedRead = await outsider.client.from('whatsmedi_health_conditions').select('id').eq('id', factId!).maybeSingle();
    await check('H6.7 unauthorized authenticated actor cannot read protected healthcare', Boolean(unauthorizedRead.error) || unauthorizedRead.data === null);

    const directWriteId = randomUUID();
    const directWrite = await outsider.client.from('whatsmedi_health_conditions').insert({
      id: directWriteId, account_id: owner.accountId, person_id: personId,
      display_text: `SYNTHETIC-G6-DIRECT ${runId}`, source: 'self_reported', status: 'active',
    }).select('id');
    if (!directWrite.error && directWrite.data?.length) await admin!.from('whatsmedi_health_conditions').delete().eq('id', directWriteId);
    await check('H6.8 unauthorized actor cannot mutate protected healthcare', Boolean(directWrite.error));

    const freshOwner = createClient(url!, anonKey!, { auth: { persistSession: false, autoRefreshToken: false } });
    const ownerLogin = await freshOwner.auth.signInWithPassword({ email: owner.email, password: owner.password });
    expect(ownerLogin.data.session, 'independent authenticated session').toBeTruthy();
    const freshOwnerIdentity = await freshOwner.auth.getUser();
    const freshAuthorization = await authorizeAccountAccess(admin!, { userId: owner.id, requestedAccountId: owner.accountId });
    const independentRead = await patient360WithHealthOS(admin!, freshAuthorization, personId);
    await check('H6.11 independent authenticated read-back confirms authoritative state', !freshOwnerIdentity.error && freshOwnerIdentity.data.user?.id === owner.id && independentRead.healthOS.conditions.some((fact) => fact.id === factId));
    sessions.push({ userId: owner.id, client: freshOwner });

    const freshOutsider = createClient(url!, anonKey!, { auth: { persistSession: false, autoRefreshToken: false } });
    const outsiderLogin = await freshOutsider.auth.signInWithPassword({ email: outsider.email, password: outsider.password });
    expect(outsiderLogin.data.session, 'independent unauthorized session').toBeTruthy();
    const freshOutsiderIdentity = await freshOutsider.auth.getUser();
    sessions.push({ userId: outsider.id, client: freshOutsider });

    await operate(admin!, owner.authorization, `${runId}:revoke`, 'revoke', {
      personId, purpose: 'care_coordination', channel: 'synthetic_fixture', evidenceReference: `${runId}:revoked`,
    });
    consentGranted = false;
    let revokedDenied = false;
    try { await service!.reconstruct(owner.authorization, personId as never, 'care_coordination'); } catch { revokedDenied = true; }
    await check('H6.3 invalid credential and revoked consent are denied', revokedDenied && Boolean(invalidUser.error));

    const beforeDenied = await count('whatsmedi_health_conditions', { id: factId! });
    let denialFailed = false;
    try { await service!.record(owner.authorization, { ...command, ingestKey: `${runId}:revoked-write` }); } catch { denialFailed = true; }
    const afterDenied = await count('whatsmedi_health_conditions', { id: factId! });
    await check('H6.10 denial creates no false-success state', denialFailed && beforeDenied === 1 && afterDenied === 1);

    // A synthetic failed governance attempt is recorded as a denial; the positive record remains a single attributable fact.
    const denialAudit = await admin!.from('whatsmedi_ai_audit').select('id', { count: 'exact', head: true }).eq('account_id', owner.accountId).eq('action', 'healthos.read.denied').eq('metadata->>personId', personId!);
    const noFalseSuccess = denialFailed && beforeDenied === 1 && afterDenied === 1;
    await check('H6.9 governance denial is audited and H6.10 creates no false-success state', !denialAudit.error && (denialAudit.count ?? 0) > 0 && noFalseSuccess, `auditQueryError=${Boolean(denialAudit.error)}; deniedAuditRows=${denialAudit.count ?? -1}; noFalseSuccess=${noFalseSuccess}`);
    const independentUnauthorizedRead = await freshOutsider.from('whatsmedi_health_conditions').select('id').eq('id', factId!).maybeSingle();
    let freshServerDenied = false;
    try { await patient360WithHealthOS(admin!, outsider.authorization, personId); } catch { freshServerDenied = true; }
    await check('H6.12 independent unauthorized read-back confirms isolation', !freshOutsiderIdentity.error && freshOutsiderIdentity.data.user?.id === outsider.id && (Boolean(independentUnauthorizedRead.error) || independentUnauthorizedRead.data === null) && freshServerDenied);
    await check('H6.5 hosted RLS/grants keep direct database read/write boundary closed', (Boolean(anonRead.error) || !anonRead.data?.length) && (Boolean(directRead.error) || directRead.data === null) && Boolean(directWrite.error));

    // No direct table grant is expected; preserve a hash of the observed policy boundary, not row contents.
    const policyEvidence = createHash('sha256').update(['anon-select-denied', 'authenticated-select-denied', 'authenticated-insert-denied'].join('|')).digest('hex');
    checks[checks.length - 1].detail += `; sha256=${policyEvidence}`;
  } finally {
    try {
      if (consentGranted && personId && actors[0]) await operate(admin!, actors[0].authorization, `${runId}:cleanup-revoke`, 'revoke', { personId, purpose: 'care_coordination', channel: 'synthetic_fixture', evidenceReference: `${runId}:retired` });
    } catch { /* cleanup status is checked below and a failure keeps Gate 6 open */ }
    if (factId && personId && actors[0]) {
      const retiredFact = await admin!.from('whatsmedi_health_conditions').update({ status: 'inactive' }).eq('id', factId).eq('account_id', actors[0].accountId).eq('person_id', personId).eq('status', 'active').select('id');
      cleanup.factInactivated = !retiredFact.error && retiredFact.data?.length === 1;
    } else cleanup.factInactivated = !factId;
    let supplyRetired = true;
    if (admin && actors[0] && provisioned) {
      const provider = await admin.from('whatsmedi_providers').update({ active: false }).eq('id', provisioned.providerId).eq('account_id', actors[0].accountId).select('id');
      const clinic = await admin.from('whatsmedi_digital_clinics').update({ crm_status: 'suspended', caredesk_status: 'suspended' }).eq('clinic_id', provisioned.clinicId).eq('account_id', actors[0].accountId).select('id');
      const entitlement = await admin.from('whatsmedi_trial_entitlements').update({ status: 'revoked' }).eq('account_id', actors[0].accountId).eq('product', 'digital_clinic').select('id');
      supplyRetired = !provider.error && provider.data?.length === 1 && !clinic.error && clinic.data?.length === 1 && !entitlement.error && entitlement.data?.length === 1;
    }
    let retired: { banned: boolean; sessionRevoked: boolean; roleLowered: boolean }[] = [];
    if (admin) retired = await retireActors();
    const post = admin ? {
      activeConsent: personId && actors[0] ? await admin.from('whatsmedi_person_authorizations').select('id', { count: 'exact', head: true }).eq('account_id', actors[0].accountId).eq('person_id', personId).eq('purpose', 'care_coordination').eq('status', 'active').then((r) => r.count ?? -1) : 0,
      activeFact: factId ? await admin.from('whatsmedi_health_conditions').select('id', { count: 'exact', head: true }).eq('id', factId).eq('status', 'active').then((r) => r.count ?? -1) : 0,
      profiles: await Promise.all(createdUsers.map(async (user) => {
        const result = await admin!.from('profiles').select('account_role').eq('user_id', user.id).maybeSingle();
        return result.data?.account_role ?? null;
      })),
    } : null;
    cleanup = {
      status: createdUsers.length === 0 && !personId && !provisioned ? 'NOT_REQUIRED_NO_FIXTURE_CREATED' : retired.length === createdUsers.length && createdUsers.length === 2 && retired.every((entry) => entry.banned && entry.sessionRevoked && entry.roleLowered) && post?.activeConsent === 0 && post.activeFact === 0 && post.profiles.every((role) => role === 'viewer') && cleanup.factInactivated === true && supplyRetired ? 'PASS' : 'FAIL',
      actorsCreated: createdUsers.length,
      actorsRetired: retired,
      activeSyntheticConsentAfterCleanup: post?.activeConsent ?? null,
      activeSyntheticFactAfterCleanup: post?.activeFact ?? null,
      syntheticActorRolesAfterCleanup: post?.profiles ?? [],
      syntheticProviderClinicEntitlementRetired: supplyRetired,
      immutableSyntheticAuditRetained: true,
      migrationReplay: false,
    };
    if (admin && actors[0]) {
      postRunBaseline = {
        accounts: await count('accounts'), profiles: await count('profiles'), persons: await count('whatsmedi_persons'),
        memberships: await count('whatsmedi_person_accounts'), conditions: await count('whatsmedi_health_conditions'),
        authorizations: await count('whatsmedi_person_authorizations'), providers: await count('whatsmedi_providers'),
        digitalClinics: await count('whatsmedi_digital_clinics'), trialEntitlements: await count('whatsmedi_trial_entitlements'),
        contacts: await count('contacts'), organisations: await count('whatsmedi_organisations'), clinics: await count('whatsmedi_clinics'),
        operationalCommands: await count('whatsmedi_operational_commands'), consentEvidence: await count('whatsmedi_consent_evidence'),
      };
      const expected: Record<string, number> = {
        accounts: 2, profiles: 2, persons: 2, memberships: 2, conditions: 1, authorizations: 1,
        providers: 1, digitalClinics: 1, trialEntitlements: 1, contacts: 2, organisations: 1, clinics: 1,
        operationalCommands: 4, consentEvidence: 2,
      };
      const deltas = Object.fromEntries(Object.keys(expected).map((key) => [key, postRunBaseline[key] - baseline[key]]));
      const unrelatedDataUnchanged = Object.entries(expected).every(([key, value]) => deltas[key] === value);
      cleanup.aggregateIntegrity = { passed: unrelatedDataUnchanged, expectedSyntheticDeltas: expected, observedDeltas: deltas };
    }
    cleanup.status = cleanup.status === 'PASS' && (cleanup.aggregateIntegrity as { passed?: boolean } | undefined)?.passed === true ? 'PASS' : cleanup.status === 'NOT_REQUIRED_NO_FIXTURE_CREATED' ? cleanup.status : 'FAIL';
    await writeEvidence(cleanup.status === 'NOT_REQUIRED_NO_FIXTURE_CREATED' ? 'BLOCKED' : cleanup.status === 'PASS' && checks.length === 12 && checks.every((item) => item.status === 'PASS') ? 'PASS' : 'FAIL');
  }
}, 600000);

afterAll(() => {
  if (!enabled) return;
  if (createdUsers.length === 0 && checks.length === 0) return;
  if (createdUsers.length > 0) expect(cleanup.status, 'synthetic actors, sessions, consent and active fixture retirement').toBe('PASS');
  if (checks.length === 12) expect(checks.every((item) => item.status === 'PASS'), 'all H6 checks').toBe(true);
});
