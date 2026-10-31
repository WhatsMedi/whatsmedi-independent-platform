import { describe, it, expect } from 'vitest';
import { assertIsolatedTestTarget } from './testing/production-target-guard';
import { createClient } from '@supabase/supabase-js';
import { spawnSync } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { authorizeAccountAccess } from './account-authorization';
import { checkBodyAccount } from './auth';
import { signupProvider } from './provider-signup';
import { patient360 } from './service';
import { resolveProviderExperience } from '@/whatsmedi/provider-experience/service';

const RUN = `${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`;
const PREFIX = `gate2-b2c-${RUN}`;
const OWNER_EMAIL = `${PREFIX}-owner@example.invalid`;
const UNVERIFIED_EMAIL = `${PREFIX}-unverified@example.invalid`;
const VIEWER_EMAIL = `${PREFIX}-viewer@example.invalid`;
const NONMEMBER_EMAIL = `${PREFIX}-nonmember@example.invalid`;
const TENANT_B_EMAIL = `${PREFIX}-tenantb@example.invalid`;
const OWNER_PHONE = `910${String(Date.now()).slice(-9)}`;

describe('Batch 2C synthetic provider activation', () => {
  it('provisions one digital clinic, workspace, and 15-day trial', async () => {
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
    const signup = {
      displayName: `SYNTHETIC ${PREFIX} provider`,
      organisationName: `SYNTHETIC ${PREFIX} organisation`,
      clinicName: `SYNTHETIC ${PREFIX} clinic`,
      providerType: 'DOCTOR',
      channel: 'web' as const,
      referralReference: `${PREFIX}-referral`,
    };
    const cleanupAccount = async (accountId: string) => {
      if (!createdAccounts.includes(accountId)) throw new Error('Refusing cleanup of an account this run did not create');
      const persons = await db.from('whatsmedi_person_accounts').select('person_id').eq('account_id', accountId);
      if (persons.error) throw persons.error;
      for (const table of [
        'whatsmedi_operational_commands', 'whatsmedi_value_events', 'whatsmedi_provider_handoffs',
        'whatsmedi_services', 'whatsmedi_digital_clinics', 'whatsmedi_trial_entitlements',
        'whatsmedi_provider_clinics', 'whatsmedi_providers', 'whatsmedi_clinics', 'whatsmedi_organisations',
        'whatsmedi_staff_roles', 'whatsmedi_wacrm_contact_mappings', 'whatsmedi_whatsapp_identities',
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
      const unverified = await createSyntheticUser(UNVERIFIED_EMAIL);
      const viewer = await createSyntheticUser(VIEWER_EMAIL);
      const nonMember = await createSyntheticUser(NONMEMBER_EMAIL);
      const tenantB = await createSyntheticUser(TENANT_B_EMAIL);
      accountB = tenantB.accountId;
      const detach = async (userId: string, autoAccountId: string) => {
        const profileDelete = await db.from('profiles').delete().eq('user_id', userId);
        if (profileDelete.error) throw profileDelete.error;
        const accountDelete = await db.from('accounts').delete().eq('id', autoAccountId).eq('owner_user_id', userId);
        if (accountDelete.error) throw accountDelete.error;
        createdAccounts.splice(createdAccounts.indexOf(autoAccountId), 1);
      };
      await detach(viewer.userId, viewer.accountId);
      await detach(nonMember.userId, nonMember.accountId);
      const viewerProfile = await db.from('profiles').insert({
        user_id: viewer.userId, account_id: accountA, account_role: 'viewer', full_name: `SYNTHETIC ${VIEWER_EMAIL}`, email: VIEWER_EMAIL,
      });
      if (viewerProfile.error) throw viewerProfile.error;
      const ownerAuth = await authorizeAccountAccess(db, { userId: ownerId, requestedAccountId: accountA, minimumRole: 'agent' });
      const unverifiedAuth = await authorizeAccountAccess(db, { userId: unverified.userId, minimumRole: 'agent' });
      await deny('unverified activation', () => signupProvider(db, unverifiedAuth, `${PREFIX}-unverified`, signup));
      await deny('unverified workspace', () => resolveProviderExperience(db, unverifiedAuth));
      const unverifiedClinics = await db.from('whatsmedi_digital_clinics').select('id').eq('account_id', unverified.accountId);
      check('unverified wrote no digital clinic', (unverifiedClinics.data?.length ?? 0) === 0, String(unverifiedClinics.data?.length));
      await deny('unauthenticated', () => authorizeAccountAccess(db, { userId: null }));
      await deny('non-member', () => authorizeAccountAccess(db, { userId: nonMember.userId }));
      await deny('cross-account', () => authorizeAccountAccess(db, { userId: ownerId, requestedAccountId: accountB }));
      await deny('insufficient role', () => authorizeAccountAccess(db, { userId: viewer.userId, requestedAccountId: accountA, minimumRole: 'agent' }));
      const viewerAuth = await authorizeAccountAccess(db, { userId: viewer.userId, requestedAccountId: accountA, minimumRole: 'viewer' });
      await deny('viewer provision', () => signupProvider(db, viewerAuth, `${PREFIX}-viewer`, signup));
      await deny('caller account self-authorization', async () => { checkBodyAccount({ accountId: accountB }, accountA); });
      await deny('service bypass', () => signupProvider(db, { accountId: accountA, userId: ownerId, role: 'owner' } as never, `${PREFIX}-bypass`, signup));

      const commandKey = `${PREFIX}-provision`;
      const first = await signupProvider(db, ownerAuth, commandKey, signup);
      const sameKey = await signupProvider(db, ownerAuth, commandKey, signup);
      check('same key replay', JSON.stringify(sameKey) === JSON.stringify(first), first.providerId);
      const otherKey = await signupProvider(db, ownerAuth, `${PREFIX}-provision-retry`, signup);
      check('retry reuses provider', otherKey.providerId === first.providerId && otherKey.clinicId === first.clinicId, otherKey.providerId);
      const reader = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
      const handoffPath = 'docs/gates/gate-2/evidence-20260926/batch2c-outcome-handoff.json';
      await writeFile(handoffPath, JSON.stringify({
        accountId: accountA,
        providerId: first.providerId,
        personId: first.personId,
        clinicId: first.clinicId,
        actorId: ownerId,
        channel: signup.channel,
        providerType: signup.providerType,
        commandKey,
      }));
      const independent = spawnSync(process.execPath, [
        'docs/gates/gate-2/evidence-20260926/batch2c-independent-readback.mjs',
        handoffPath,
      ], { encoding: 'utf8' });
      evidence.independentRuntime = { status: independent.status, stdout: independent.stdout, stderr: independent.stderr };
      check('independent runtime read-back', independent.status === 0, independent.stdout || independent.stderr || 'no output');
      const context = await resolveProviderExperience(reader, ownerAuth);
      check('workspace account', context.accountId === accountA, context.accountId);
      check('workspace provider', context.providerId === first.providerId, context.providerId ?? 'missing');
      check('workspace role', context.role === 'owner', context.role);
      check('workspace clinic activation', context.activatedCapabilities.crm === true && context.activatedCapabilities.caredesk === true, JSON.stringify(context.activatedCapabilities));
      check('workspace trial', context.entitlements.digitalClinic === true, String(context.entitlements.trialEndsAt));
      const trialStart = new Date(context.entitlements.trialStartsAt).getTime();
      const trialEnd = new Date(context.entitlements.trialEndsAt).getTime();
      check('workspace trial length', Math.round((trialEnd - trialStart) / 86400000) === 15, context.entitlements.trialEndsAt);
      const tenantAuth = await authorizeAccountAccess(db, { userId: tenantB.userId, minimumRole: 'agent' });
      await deny('tenant patient read', () => patient360(db, tenantAuth, first.personId));
      await deny('tenant workspace', () => resolveProviderExperience(db, tenantAuth));
      evidence.identifiers = { ownerId, accountA, accountB, providerId: first.providerId, clinicId: first.clinicId, personId: first.personId };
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
        for (const accountId of [accountA, accountB, ...createdAccounts]) {
          if (!accountId) continue;
          const account = await db.from('accounts').delete().eq('id', accountId);
          if (account.error && !/0 rows/.test(account.error.message)) cleanupErrors.push(account.error.message);
        }
        for (const userId of createdUsers) {
          const removed = await db.auth.admin.deleteUser(userId);
          if (removed.error) cleanupErrors.push(removed.error.message);
        }
        const remain = accountA
          ? await db.from('whatsmedi_digital_clinics').select('id').eq('account_id', accountA)
          : { data: [], error: null };
        evidence.cleanup = { errors: cleanupErrors, digitalClinicRemains: remain.data };
      } catch (error) {
        cleanupErrors.push(error instanceof Error ? error.message : 'cleanup failed');
        evidence.cleanup = { errors: cleanupErrors };
      }
      await writeFile('docs/gates/gate-2/evidence-20260926/batch2c-provider-activation.json', JSON.stringify(evidence, null, 2));
    }
  }, 180000);
});
