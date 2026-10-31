import { describe, expect, it } from 'vitest';
import { assertIsolatedTestTarget } from './testing/production-target-guard';
import { createClient } from '@supabase/supabase-js';
import { spawnSync } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { authorizeAccountAccess } from './account-authorization';
import { checkBodyAccount } from './auth';
import { operate } from './service';
import { signupProvider } from './provider-signup';
import { resolveProviderExperience } from '@/whatsmedi/provider-experience/service';

const RUN = `${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`;
const PREFIX = `gate2-b2d-${RUN}`;
const OWNER_PHONE = `910${String(Date.now()).slice(-9)}`;
const PATIENT_PHONE = `911${String(Date.now()).slice(-9)}`;

describe('Batch 2D integrated patient and provider spine', () => {
  it('links one synthetic patient journey to one operational provider clinic', async () => {
    assertIsolatedTestTarget();
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
    expect(new URL(url).hostname).toBe('tyaittqixrzufrqbppqb.supabase.co');
    const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    const evidence: Record<string, unknown> = { prefix: PREFIX, schemaModified: false };
    const assertions: { name: string; pass: boolean; detail: string }[] = [];
    const check = (name: string, pass: boolean, detail: string) => {
      assertions.push({ name, pass, detail });
      if (!pass) throw new Error(`${name}: ${detail}`);
    };
    const deny = async (name: string, fn: () => Promise<unknown>) => {
      let denied: { message?: string } | null = null;
      try { await fn(); } catch (error) { denied = error as { message?: string }; }
      evidence[name] = denied ? { message: denied.message } : { message: 'succeeded' };
      check(name, denied != null, denied?.message ?? 'succeeded');
    };
    const createdUsers: string[] = [];
    const createdAccounts: string[] = [];
    let accountA = '';
    let ownerId = '';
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
      const createSyntheticUser = async (email: string, phone?: string) => {
        const created = await db.auth.admin.createUser({
          email, password: crypto.randomUUID(), email_confirm: true, phone,
          phone_confirm: phone ? true : undefined,
          user_metadata: { full_name: `SYNTHETIC ${email}` },
        });
        if (created.error || !created.data.user) throw new Error(created.error?.message ?? 'user create failed');
        createdUsers.push(created.data.user.id);
        const profile = await db.from('profiles').select('account_id').eq('user_id', created.data.user.id).single();
        if (profile.error) throw profile.error;
        createdAccounts.push(profile.data.account_id);
        return { userId: created.data.user.id, accountId: profile.data.account_id as string };
      };
      const owner = await createSyntheticUser(`${PREFIX}-owner@example.invalid`, OWNER_PHONE);
      ownerId = owner.userId;
      accountA = owner.accountId;
      const viewer = await createSyntheticUser(`${PREFIX}-viewer@example.invalid`);
      const outsider = await createSyntheticUser(`${PREFIX}-outsider@example.invalid`);
      const unverified = await createSyntheticUser(`${PREFIX}-unverified@example.invalid`);
      const detach = async (userId: string, autoAccountId: string) => {
        const profileDelete = await db.from('profiles').delete().eq('user_id', userId);
        if (profileDelete.error) throw profileDelete.error;
        const accountDelete = await db.from('accounts').delete().eq('id', autoAccountId).eq('owner_user_id', userId);
        if (accountDelete.error) throw accountDelete.error;
        createdAccounts.splice(createdAccounts.indexOf(autoAccountId), 1);
      };
      await detach(viewer.userId, viewer.accountId);
      const viewerProfile = await db.from('profiles').insert({
        user_id: viewer.userId, account_id: accountA, account_role: 'viewer',
        full_name: `SYNTHETIC ${PREFIX} viewer`, email: `${PREFIX}-viewer@example.invalid`,
      });
      if (viewerProfile.error) throw viewerProfile.error;
      const ownerAuth = await authorizeAccountAccess(db, { userId: ownerId, requestedAccountId: accountA, minimumRole: 'agent' });
      const signup = {
        displayName: `SYNTHETIC ${PREFIX} provider`,
        organisationName: `SYNTHETIC ${PREFIX} organisation`,
        clinicName: `SYNTHETIC ${PREFIX} clinic`,
        providerType: 'DOCTOR',
        channel: 'qr' as const,
      };
      await deny('malformed channel', () => signupProvider(db, ownerAuth, `${PREFIX}-bad-channel`, { ...signup, channel: 'sms' }));
      await deny('unauthenticated', () => authorizeAccountAccess(db, { userId: null }));
      await deny('caller account', async () => { checkBodyAccount({ accountId: outsider.accountId }, accountA); });
      await deny('service bypass', () => signupProvider(db, { accountId: accountA, userId: ownerId, role: 'owner' } as never, `${PREFIX}-bypass`, signup));
      const unverifiedAuth = await authorizeAccountAccess(db, { userId: unverified.userId, minimumRole: 'agent' });
      await deny('unverified provider', () => signupProvider(db, unverifiedAuth, `${PREFIX}-unverified`, signup));
      const viewerAuth = await authorizeAccountAccess(db, { userId: viewer.userId, requestedAccountId: accountA, minimumRole: 'viewer' });
      await deny('viewer workspace', () => resolveProviderExperience(db, viewerAuth));
      await deny('insufficient role', () => authorizeAccountAccess(db, { userId: viewer.userId, requestedAccountId: accountA, minimumRole: 'agent' }));
      const first = await signupProvider(db, ownerAuth, `${PREFIX}-signup`, signup);
      const replay = await signupProvider(db, ownerAuth, `${PREFIX}-signup`, signup);
      check('provider replay', JSON.stringify(replay) === JSON.stringify(first), first.providerId);
      const context = await resolveProviderExperience(db, ownerAuth);
      check('provider ready', context.accountId === accountA && context.providerId === first.providerId && context.activatedCapabilities.crm === true && context.activatedCapabilities.caredesk === true && context.entitlements.digitalClinic === true, context.role);
      const run = (name: string, operation: Parameters<typeof operate>[3], payload: Record<string, unknown>) =>
        operate(db, ownerAuth, `${PREFIX}-${name}`, operation, payload);
      const service = await run('service', 'service', { providerId: first.providerId, clinicId: first.clinicId, name: `SYNTHETIC ${PREFIX} consultation` });
      await deny('missing identity', () => run('bad-entry', 'entry', { name: 'SYNTHETIC', phone: '' }));
      const entry = await run('entry', 'entry', { name: `SYNTHETIC ${PREFIX} patient`, phone: PATIENT_PHONE });
      const repeatEntry = await run('entry', 'entry', { name: `SYNTHETIC ${PREFIX} patient`, phone: PATIENT_PHONE });
      check('person replay', repeatEntry.personId === entry.personId && repeatEntry.journeyId === entry.journeyId, entry.personId);
      await deny('missing consent', () => run('no-consent', 'transition', { journeyId: entry.journeyId, state: 'INTAKE' }));
      for (const purpose of ['care_coordination', 'appointment_booking', 'follow_up']) {
        await run(`consent-${purpose}`, 'consent', { personId: entry.personId, purpose, channel: 'synthetic_fixture', evidenceReference: PREFIX });
      }
      const outsiderAuth = await authorizeAccountAccess(db, { userId: outsider.userId, minimumRole: 'agent' });
      await deny('cross-account journey', () => operate(db, outsiderAuth, `${PREFIX}-foreign-journey`, 'transition', { journeyId: entry.journeyId, state: 'INTAKE' }));
      await deny('cross-account workspace', () => resolveProviderExperience(db, outsiderAuth));
      await deny('invalid transition', () => run('invalid', 'transition', { journeyId: entry.journeyId, state: 'CLOSED' }));
      await run('intake', 'transition', { journeyId: entry.journeyId, state: 'INTAKE' });
      await run('need', 'transition', { journeyId: entry.journeyId, state: 'NEED_IDENTIFIED', description: `SYNTHETIC ${PREFIX} request` });
      await deny('provider unavailable', () => run('missing-service', 'transition', { journeyId: entry.journeyId, state: 'SERVICE_SELECTED', serviceId: crypto.randomUUID() }));
      await run('service-selected', 'transition', { journeyId: entry.journeyId, state: 'SERVICE_SELECTED', serviceId: service.serviceId });
      const pending = await run('action-pending', 'transition', { journeyId: entry.journeyId, state: 'ACTION_PENDING', scheduledAt: new Date(Date.now() + 3600000).toISOString() });
      const appointment = await db.from('whatsmedi_appointments').select('id,provider_id,metadata').eq('id', pending.resourceId).single();
      if (appointment.error) throw appointment.error;
      check('pending booking', appointment.data.provider_id === first.providerId && appointment.data.metadata.bookingState === 'pending' && appointment.data.metadata.externalConfirmation === false, appointment.data.id);
      await run('action-completed', 'transition', { journeyId: entry.journeyId, state: 'ACTION_COMPLETED', evidenceReference: `${PREFIX} attestation` });
      const queued = await run('communicate', 'communicate', { journeyId: entry.journeyId, purpose: 'care_coordination', content: `SYNTHETIC ${PREFIX} queued only` });
      const communication = await db.from('whatsmedi_journey_communications').select('status,message_id').eq('id', queued.communicationId).single();
      check('communication pending', communication.data?.status === 'queued' && communication.data.message_id == null, communication.data?.status ?? 'missing');
      await run('follow-up-due', 'transition', { journeyId: entry.journeyId, state: 'FOLLOW_UP_DUE', scheduledAt: new Date(Date.now() + 7200000).toISOString() });
      await run('follow-up-completed', 'transition', { journeyId: entry.journeyId, state: 'FOLLOW_UP_COMPLETED', evidenceReference: `${PREFIX} follow-up` });
      const outcomeKey = `${PREFIX}-outcome`;
      const outcome = await run('outcome', 'transition', { journeyId: entry.journeyId, state: 'OUTCOME_RECORDED', result: `SYNTHETIC ${PREFIX} resolved` });
      const outcomeReplay = await run('outcome', 'transition', { journeyId: entry.journeyId, state: 'OUTCOME_RECORDED', result: `SYNTHETIC ${PREFIX} resolved` });
      check('outcome replay', JSON.stringify(outcomeReplay) === JSON.stringify(outcome), outcome.resourceId);
      const handoffPath = 'docs/gates/gate-2/evidence-20260926/batch2d-outcome-handoff.json';
      await writeFile(handoffPath, JSON.stringify({
        accountId: accountA, actorId: ownerId, providerId: first.providerId, clinicId: first.clinicId,
        serviceId: service.serviceId, personId: entry.personId, journeyId: entry.journeyId,
        appointmentId: pending.resourceId, outcomeId: outcome.resourceId, outcomeKey,
      }));
      const independent = spawnSync(process.execPath, [
        'docs/gates/gate-2/evidence-20260926/batch2d-independent-readback.mjs', handoffPath,
      ], { encoding: 'utf8' });
      evidence.independentRuntime = { status: independent.status, stdout: independent.stdout, stderr: independent.stderr };
      check('independent runtime read-back', independent.status === 0, independent.stdout || independent.stderr || 'no output');
      await run('closed', 'transition', { journeyId: entry.journeyId, state: 'CLOSED' });
      const stepsBefore = await db.from('whatsmedi_journey_steps').select('id', { count: 'exact', head: true }).eq('journey_id', entry.journeyId);
      await deny('terminal mutation', () => run('leave-closed', 'transition', { journeyId: entry.journeyId, state: 'INTAKE' }));
      const stepsAfter = await db.from('whatsmedi_journey_steps').select('id', { count: 'exact', head: true }).eq('journey_id', entry.journeyId);
      check('terminal wrote nothing', stepsBefore.count === stepsAfter.count, `${stepsBefore.count}->${stepsAfter.count}`);
      evidence.identifiers = { prefix: PREFIX, accountA, ownerId, providerId: first.providerId, journeyId: entry.journeyId, outcomeId: outcome.resourceId };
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
        for (const accountId of [...createdAccounts]) await cleanupAccount(accountId);
        for (const userId of createdUsers) {
          const profile = await db.from('profiles').delete().eq('user_id', userId);
          if (profile.error) cleanupErrors.push(profile.error.message);
        }
        for (const accountId of createdAccounts) {
          const account = await db.from('accounts').delete().eq('id', accountId);
          if (account.error) cleanupErrors.push(account.error.message);
        }
        for (const userId of createdUsers) {
          const removed = await db.auth.admin.deleteUser(userId);
          if (removed.error) cleanupErrors.push(removed.error.message);
        }
        evidence.cleanup = { errors: cleanupErrors };
      } catch (error) {
        cleanupErrors.push(error instanceof Error ? error.message : 'cleanup failed');
        evidence.cleanup = { errors: cleanupErrors };
      }
      await writeFile('docs/gates/gate-2/evidence-20260926/batch2d-integration.json', JSON.stringify(evidence, null, 2));
    }
  }, 180000);
});
