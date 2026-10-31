import { describe, it, expect } from 'vitest';
import { createClient } from '@supabase/supabase-js';
import { spawnSync } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { authorizeAccountAccess } from './account-authorization';
import { operate, patient360 } from './service';
import { checkBodyAccount } from './auth';

const PREFIX = 'gate2-b2b-synth-20260926b';
const OWNER_EMAIL = `${PREFIX}-owner@example.invalid`;
const VIEWER_EMAIL = `${PREFIX}-viewer@example.invalid`;
const NONMEMBER_EMAIL = `${PREFIX}-nonmember@example.invalid`;
const TENANT_B_EMAIL = `${PREFIX}-tenantb@example.invalid`;
const OWNER_PHONE = '910261209021';
const PATIENT_PHONE = '910261209022';

describe('Batch 2B synthetic outcome read-back', () => {
  it('reads the canonical outcome row and the patient spine', async () => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
    expect(new URL(url).hostname).toBe('tyaittqixrzufrqbppqb.supabase.co');
    const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    const anon = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const evidence: Record<string, unknown> = { prefix: PREFIX, schemaModified: false };
    const assertions: { name: string; pass: boolean; detail: string }[] = [];
    const check = (name: string, pass: boolean, detail: string) => {
      assertions.push({ name, pass, detail });
      if (!pass) throw new Error(`${name}: ${detail}`);
    };
    const deny = async (name: string, fn: () => Promise<unknown>) => {
      let denied: { message?: string; code?: string } | null = null;
      try {
        await fn();
      } catch (error) {
        denied = error as { message?: string; code?: string };
      }
      evidence[name] = denied ? { message: denied.message, code: denied.code ?? null } : { message: 'succeeded' };
      check(name, denied != null, denied?.message ?? 'succeeded');
    };
    const createdUsers: string[] = [];
    const createdAccounts: string[] = [];
    let accountA = '';
    let accountB = '';
    let ownerId = '';
    let viewerId = '';
    let nonMemberId = '';
    let tenantBId = '';
    let journeyId = '';
    const cleanupAccount = async (accountId: string) => {
      if (!createdAccounts.includes(accountId)) throw new Error('Refusing cleanup of an account this run did not create');
      const persons = await db.from('whatsmedi_person_accounts').select('person_id').eq('account_id', accountId);
      if (persons.error) throw persons.error;
      const conversations = await db.from('conversations').select('id').eq('account_id', accountId);
      if (conversations.error) throw conversations.error;
      for (const conversation of conversations.data ?? []) {
        const messages = await db.from('messages').delete().eq('conversation_id', conversation.id);
        if (messages.error) throw messages.error;
      }
      for (const table of [
        'whatsmedi_operational_commands', 'whatsmedi_value_events', 'whatsmedi_journey_communications',
        'whatsmedi_outcomes', 'whatsmedi_follow_ups', 'whatsmedi_appointments', 'whatsmedi_crm_actions',
        'whatsmedi_journey_steps', 'whatsmedi_journeys', 'whatsmedi_needs', 'whatsmedi_consent_evidence',
        'whatsmedi_person_authorizations', 'whatsmedi_health_events', 'whatsmedi_ai_audit',
        'whatsmedi_services', 'whatsmedi_digital_clinics', 'whatsmedi_trial_entitlements',
        'whatsmedi_provider_clinics', 'whatsmedi_providers', 'whatsmedi_clinics', 'whatsmedi_organisations',
        'conversations', 'whatsmedi_wacrm_contact_mappings', 'whatsmedi_whatsapp_identities',
        'whatsmedi_person_accounts', 'contacts',
      ]) {
        const deleted = await db.from(table).delete().eq('account_id', accountId);
        if (deleted.error) throw deleted.error;
      }
      for (const person of persons.data ?? []) {
        const deleted = await db.from('whatsmedi_persons').delete().eq('id', person.person_id);
        if (deleted.error) throw deleted.error;
      }
    };
    try {
      console.log(JSON.stringify({ beforeWrites: true, prefix: PREFIX, phones: [OWNER_PHONE, PATIENT_PHONE] }));
      const createSyntheticUser = async (email: string, phone?: string) => {
        const created = await db.auth.admin.createUser({
          email,
          password: crypto.randomUUID(),
          email_confirm: true,
          phone,
          phone_confirm: phone ? true : undefined,
          user_metadata: { full_name: `SYNTHETIC ${email}` },
        });
        if (created.error || !created.data.user) throw new Error(created.error?.message ?? 'user create failed');
        createdUsers.push(created.data.user.id);
        const profile = await db.from('profiles').select('account_id,account_role').eq('user_id', created.data.user.id).single();
        if (profile.error) throw profile.error;
        createdAccounts.push(profile.data.account_id);
        return { userId: created.data.user.id, accountId: profile.data.account_id as string, role: profile.data.account_role as string };
      };
      const owner = await createSyntheticUser(OWNER_EMAIL, OWNER_PHONE);
      ownerId = owner.userId;
      accountA = owner.accountId;
      const viewer = await createSyntheticUser(VIEWER_EMAIL);
      viewerId = viewer.userId;
      const nonMember = await createSyntheticUser(NONMEMBER_EMAIL);
      nonMemberId = nonMember.userId;
      const tenantB = await createSyntheticUser(TENANT_B_EMAIL);
      tenantBId = tenantB.userId;
      accountB = tenantB.accountId;
      const detach = async (userId: string, autoAccountId: string) => {
        const profileDelete = await db.from('profiles').delete().eq('user_id', userId);
        if (profileDelete.error) throw profileDelete.error;
        const accountDelete = await db.from('accounts').delete().eq('id', autoAccountId).eq('owner_user_id', userId);
        if (accountDelete.error) throw accountDelete.error;
        createdAccounts.splice(createdAccounts.indexOf(autoAccountId), 1);
      };
      await detach(viewerId, viewer.accountId);
      await detach(nonMemberId, nonMember.accountId);
      const viewerProfile = await db.from('profiles').insert({
        user_id: viewerId, account_id: accountA, account_role: 'viewer', full_name: `SYNTHETIC ${VIEWER_EMAIL}`, email: VIEWER_EMAIL,
      });
      if (viewerProfile.error) throw viewerProfile.error;
      const ownerAuth = await authorizeAccountAccess(db, { userId: ownerId, requestedAccountId: accountA, minimumRole: 'agent' });
      check('authenticated member', ownerAuth.accountId === accountA, ownerAuth.role);
      await deny('unauthenticated', () => authorizeAccountAccess(db, { userId: null }));
      await deny('non-member', () => authorizeAccountAccess(db, { userId: nonMemberId }));
      await deny('cross-account', () => authorizeAccountAccess(db, { userId: ownerId, requestedAccountId: accountB }));
      await deny('insufficient role', () => authorizeAccountAccess(db, { userId: viewerId, requestedAccountId: accountA, minimumRole: 'agent' }));
      await deny('caller account self-authorization', async () => { checkBodyAccount({ accountId: accountB }, accountA); });
      await deny('service bypass', () => operate(db, { accountId: accountA, userId: ownerId, role: 'owner' } as never, `${PREFIX}-bypass`, 'entry', { name: 'x', phone: PATIENT_PHONE }));

      const run = (name: string, operation: Parameters<typeof operate>[3], payload: Record<string, unknown>) =>
        operate(db, ownerAuth, `${PREFIX}-${name}`, operation, payload);
      const provision = await run('provision', 'provision', {
        displayName: `SYNTHETIC ${PREFIX} provider`,
        organisationName: `SYNTHETIC ${PREFIX} organisation`,
        clinicName: `SYNTHETIC ${PREFIX} clinic`,
        providerType: 'DOCTOR',
      });
      await run('provision', 'provision', {
        displayName: `SYNTHETIC ${PREFIX} provider`,
        organisationName: `SYNTHETIC ${PREFIX} organisation`,
        clinicName: `SYNTHETIC ${PREFIX} clinic`,
        providerType: 'DOCTOR',
      });
      const service = await run('service', 'service', { providerId: provision.providerId, clinicId: provision.clinicId, name: `SYNTHETIC ${PREFIX} consultation` });
      const entry = await run('entry', 'entry', { name: `SYNTHETIC ${PREFIX} patient`, phone: PATIENT_PHONE });
      journeyId = entry.journeyId;
      for (const purpose of ['care_coordination', 'appointment_booking', 'follow_up']) {
        await run(`consent-${purpose}`, 'consent', { personId: entry.personId, purpose, channel: 'synthetic_fixture', evidenceReference: PREFIX });
      }
      const consent = await db.from('whatsmedi_consent_evidence').select('id,account_id,captured_by,operation').eq('account_id', accountA);
      check('consent rows', (consent.data?.length ?? 0) === 3 && consent.data!.every((row) => row.captured_by === ownerId && row.operation === 'grant'), String(consent.data?.length));
      await deny('invalid transition', () => run('invalid', 'transition', { journeyId, state: 'CLOSED' }));
      await run('intake', 'transition', { journeyId, state: 'INTAKE' });
      await run('intake', 'transition', { journeyId, state: 'INTAKE' });
      const crm = await db.from('whatsmedi_crm_actions').select('id,account_id,journey_id,owner_user_id,status').eq('journey_id', journeyId).eq('account_id', accountA);
      check('crm row', crm.data?.length === 1 && crm.data[0].owner_user_id === ownerId, String(crm.data?.length));
      await run('need', 'transition', { journeyId, state: 'NEED_IDENTIFIED', description: `SYNTHETIC ${PREFIX} request` });
      await run('service-selected', 'transition', { journeyId, state: 'SERVICE_SELECTED', serviceId: service.serviceId });
      await run('action-pending', 'transition', { journeyId, state: 'ACTION_PENDING', scheduledAt: new Date(Date.now() + 3600000).toISOString() });
      const appointment = await db.from('whatsmedi_appointments').select('id,account_id,person_id,journey_id,status').eq('journey_id', journeyId).eq('account_id', accountA).single();
      if (appointment.error) throw appointment.error;
      check('appointment row', appointment.data.person_id === entry.personId, appointment.data.id);
      await run('action-completed', 'transition', { journeyId, state: 'ACTION_COMPLETED', evidenceReference: `${PREFIX} attestation` });
      const appointmentStatus = await db.from('whatsmedi_appointments').select('status').eq('id', appointment.data.id).eq('account_id', accountA).single();
      check('appointment status', appointmentStatus.data?.status === 'completed', appointmentStatus.data?.status ?? 'missing');
      const queued = await run('communicate', 'communicate', { journeyId, purpose: 'care_coordination', content: `SYNTHETIC ${PREFIX} queued only` });
      const communication = await db.from('whatsmedi_journey_communications').select('id,account_id,journey_id,status,message_id').eq('id', queued.communicationId).eq('account_id', accountA).single();
      check('queued communication', communication.data?.status === 'queued' && communication.data.message_id == null && communication.data.journey_id === journeyId, communication.data?.status ?? 'missing');
      await run('follow-up-due', 'transition', { journeyId, state: 'FOLLOW_UP_DUE', scheduledAt: new Date(Date.now() + 7200000).toISOString() });
      await run('follow-up-completed', 'transition', { journeyId, state: 'FOLLOW_UP_COMPLETED', evidenceReference: `${PREFIX} follow-up` });
      const followUp = await db.from('whatsmedi_follow_ups').select('id,account_id,person_id,journey_id,owner_user_id,status').eq('journey_id', journeyId).eq('account_id', accountA).single();
      check('follow-up row', followUp.data?.status === 'completed' && followUp.data.person_id === entry.personId && followUp.data.owner_user_id === ownerId, followUp.data?.status ?? 'missing');
      const outcomeTransition = await run('outcome', 'transition', { journeyId, state: 'OUTCOME_RECORDED', result: `SYNTHETIC ${PREFIX} resolved` });
      const outcomeReplay = await run('outcome', 'transition', { journeyId, state: 'OUTCOME_RECORDED', result: `SYNTHETIC ${PREFIX} resolved` });
      check('outcome replay result', JSON.stringify(outcomeReplay) === JSON.stringify(outcomeTransition), outcomeTransition.resourceId ?? 'missing resource');
      const reader = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
      const outcome = await reader.from('whatsmedi_outcomes').select('id,account_id,person_id,contact_id,journey_id,appointment_id,follow_up_id,outcome_type,result,status,occurred_at,created_at,metadata').eq('journey_id', journeyId).eq('account_id', accountA);
      check('one outcome row', outcome.data?.length === 1, String(outcome.data?.length));
      const row = outcome.data![0];
      evidence.outcome = { id: row.id, account_id: row.account_id, person_id: row.person_id, journey_id: row.journey_id, status: row.status, occurred_at: row.occurred_at, created_at: row.created_at, actorId: (row.metadata as { actorId?: string }).actorId };
      check('outcome id', row.id === outcomeTransition.resourceId, row.id);
      check('outcome person', row.person_id === entry.personId, row.person_id);
      check('outcome journey', row.journey_id === journeyId, row.journey_id);
      check('outcome account', row.account_id === accountA, row.account_id);
      check('outcome actor', (row.metadata as { actorId?: string }).actorId === ownerId, (row.metadata as { actorId?: string }).actorId ?? 'missing');
      check('outcome timestamp', Boolean(row.occurred_at && row.created_at), 'missing timestamp');
      check('outcome links', row.appointment_id === appointment.data.id && row.follow_up_id === followUp.data!.id, 'link mismatch');
      const journeyState = await reader.from('whatsmedi_journeys').select('state,account_id,owner_user_id').eq('id', journeyId).single();
      check('outcome journey state', journeyState.data?.state === 'OUTCOME_RECORDED', journeyState.data?.state ?? 'missing');
      const handoffPath = 'docs/gates/gate-2/evidence-20260926/batch2b-outcome-handoff.json';
      await writeFile(handoffPath, JSON.stringify({
        id: row.id,
        accountId: accountA,
        personId: entry.personId,
        journeyId,
        actorId: ownerId,
      }));
      const independent = spawnSync(process.execPath, [
        'docs/gates/gate-2/evidence-20260926/batch2b-independent-readback.mjs',
        handoffPath,
      ], { encoding: 'utf8' });
      evidence.independentRuntime = {
        status: independent.status,
        stdout: independent.stdout,
        stderr: independent.stderr,
      };
      check('independent runtime read-back', independent.status === 0, independent.stdout || independent.stderr || 'no output');
      const audit = await reader.from('whatsmedi_ai_audit').select('id,action,correlation_id,metadata').eq('account_id', accountA).eq('correlation_id', `${PREFIX}-outcome`).single();
      check('outcome audit linkage', audit.data?.metadata?.resourceId === row.id && audit.data?.metadata?.journeyId === journeyId, audit.data?.action ?? 'missing');
      const projection = await patient360(reader, ownerAuth, entry.personId);
      check('patient 360 outcome', projection.outcomes.some((item) => item.id === row.id), String(projection.outcomes.length));
      check('patient 360 timeline', projection.timeline.length > 0, String(projection.timeline.length));
      const timeline = await reader.from('whatsmedi_health_events').select('id,account_id,person_id,event_type,recorded_by').eq('account_id', accountA).eq('person_id', entry.personId);
      check('timeline rows', (timeline.data?.length ?? 0) > 0 && timeline.data!.every((event) => event.recorded_by === ownerId), String(timeline.data?.length));
      const tenantBAuth = await authorizeAccountAccess(db, { userId: tenantBId, minimumRole: 'agent' });
      await deny('tenant outcome read', () => patient360(db, tenantBAuth, entry.personId));
      const anonOutcome = await anon.from('whatsmedi_outcomes').select('id').eq('id', row.id);
      check('anon outcome denied', (anonOutcome.data?.length ?? 0) === 0, anonOutcome.error?.code ?? 'visible');
      await run('closed', 'transition', { journeyId, state: 'CLOSED' });
      const closed = await reader.from('whatsmedi_journeys').select('state').eq('id', journeyId).single();
      check('closed state', closed.data?.state === 'CLOSED', closed.data?.state ?? 'missing');
      const stepsBefore = await db.from('whatsmedi_journey_steps').select('id', { count: 'exact', head: true }).eq('journey_id', journeyId);
      await deny('terminal protection', () => run('leave-closed', 'transition', { journeyId, state: 'INTAKE' }));
      const stepsAfter = await db.from('whatsmedi_journey_steps').select('id', { count: 'exact', head: true }).eq('journey_id', journeyId);
      check('terminal wrote nothing', stepsBefore.count === stepsAfter.count, `${stepsBefore.count}->${stepsAfter.count}`);
      evidence.identifiers = { ownerId, accountA, accountB, journeyId, outcomeId: row.id, personId: entry.personId };
      evidence.assertions = assertions;
      evidence.result = 'PASS';
    } catch (error) {
      evidence.result = 'FAIL';
      evidence.failure = error instanceof Error ? error.message : 'failed';
      evidence.assertions = assertions;
      throw error;
    } finally {
      const cleanupErrors: string[] = [];
      try {
        if (accountA) await cleanupAccount(accountA);
        if (accountB) await cleanupAccount(accountB);
        if (viewerId && accountA) {
          const profile = await db.from('profiles').delete().eq('user_id', viewerId).eq('account_id', accountA);
          if (profile.error) cleanupErrors.push(profile.error.message);
        }
        for (const [accountId, userId] of [[accountA, ownerId], [accountB, tenantBId]] as const) {
          if (!accountId || !userId) continue;
          const profile = await db.from('profiles').delete().eq('user_id', userId).eq('account_id', accountId);
          if (profile.error) cleanupErrors.push(profile.error.message);
          const account = await db.from('accounts').delete().eq('id', accountId).eq('owner_user_id', userId);
          if (account.error) cleanupErrors.push(account.error.message);
        }
        for (const userId of createdUsers) {
          const removed = await db.auth.admin.deleteUser(userId);
          if (removed.error) cleanupErrors.push(removed.error.message);
        }
        const remain = journeyId ? await db.from('whatsmedi_outcomes').select('id').eq('journey_id', journeyId) : { data: [], error: null };
        evidence.cleanup = { errors: cleanupErrors, outcomeRemains: remain.data };
      } catch (error) {
        cleanupErrors.push(error instanceof Error ? error.message : 'cleanup failed');
        evidence.cleanup = { errors: cleanupErrors };
      }
      await writeFile('docs/gates/gate-2/evidence-20260926/batch2b-outcome-readback.json', JSON.stringify(evidence, null, 2));
    }
  }, 600000);
});
