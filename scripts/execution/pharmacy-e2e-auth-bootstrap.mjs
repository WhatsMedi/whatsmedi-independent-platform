import { randomBytes, randomUUID } from 'node:crypto';
import nextEnv from '@next/env';
import { createClient } from '@supabase/supabase-js';

const { loadEnvConfig } = nextEnv;
loadEnvConfig(process.cwd());
const accountId = 'f61d52be-b2b1-459d-8dc9-0397db49c31d';
const foreignAccountId = process.env.PHARMACY_E2E_FOREIGN_ACCOUNT_ID;
const password = () => randomBytes(24).toString('base64url') + 'Aa9!';

export async function bootstrapPharmacyE2EActors() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !anonKey || !serviceKey) throw new Error('BOOTSTRAP_CONFIG_MISSING');
  if (!url.includes('supabase.co')) throw new Error('BOOTSTRAP_TARGET_NOT_HOSTED_PREVIEW');
  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const runId = 'pharmacy-e2e-' + randomUUID();
  async function findUser(email) {
    for (let page = 1; page <= 20; page += 1) {
      const listed = await admin.auth.admin.listUsers({ page, perPage: 100 });
      if (listed.error) throw new Error('AUTH_LIST_FAILED:' + (listed.error.code ?? 'unknown'));
      const user = listed.data.users.find((candidate) => candidate.email === email);
      if (user) return user;
      if (listed.data.users.length < 100) break;
    }
    return null;
  }
  async function createActor(role, actorAccountId = accountId) {
  const email = `pharmacy-e2e-${role}@example.invalid`;
  const secret = password();
  let user = await findUser(email);
  const reused = Boolean(user);
  if (!user) {
    const created = await admin.auth.admin.createUser({ email, password: secret, email_confirm: true, user_metadata: { synthetic: true, pharmacy_e2e: 'pharmacy-e2e', actor_role: role } });
    if (created.error || !created.data.user) throw new Error('AUTH_CREATE_FAILED:' + (created.error?.code ?? 'unknown'));
    user = created.data.user;
  } else {
    const updatedAuth = await admin.auth.admin.updateUserById(user.id, { password: secret, email_confirm: true, user_metadata: { ...(user.user_metadata ?? {}), synthetic: true, actor_role: role } });
    if (updatedAuth.error || !updatedAuth.data.user) throw new Error('AUTH_UPDATE_FAILED:' + (updatedAuth.error?.code ?? 'unknown'));
    user = updatedAuth.data.user;
  }
  const updated = await admin.from('profiles').update({ account_id: actorAccountId, account_role: role === 'pharmacist' ? 'agent' : 'viewer' }).eq('user_id', user.id).select('user_id,account_id,account_role').single();
  if (updated.error || !updated.data) throw new Error('PROFILE_BIND_FAILED:' + (updated.error?.code ?? 'unknown'));
  const client = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const signed = await client.auth.signInWithPassword({ email, password: secret });
  if (signed.error || !signed.data.session) throw new Error('AUTH_SIGNIN_FAILED');
  const identity = await client.auth.getUser();
  if (identity.error || identity.data.user?.id !== user.id) throw new Error('AUTH_IDENTITY_MISMATCH');
  return { userId: user.id, accountId: actorAccountId, accountRole: updated.data.account_role, reused, tokenPresent: true, expiresAt: signed.data.session.expires_at ?? null, session: signed.data.session, client };
  }

  if (!foreignAccountId || foreignAccountId === accountId) throw new Error('BOOTSTRAP_ACTOR_ISOLATION_FAILED');
  const owner = await createActor('owner-seeker', accountId);
  const foreign = await createActor('foreign-seeker', foreignAccountId);
  const pharmacist = await createActor('pharmacist');
  if (owner.userId === foreign.userId || owner.accountId === foreign.accountId || pharmacist.userId === owner.userId || pharmacist.userId === foreign.userId) throw new Error('BOOTSTRAP_ACTOR_ISOLATION_FAILED');
  return { runId, owner, foreign, pharmacist };
}

if (process.argv[1] && import.meta.url === `file://${process.argv[1].replaceAll('\\', '/')}`) {
  const actors = await bootstrapPharmacyE2EActors();
  console.log(JSON.stringify({ runId: actors.runId, owner: actors.owner, foreign: actors.foreign, pharmacist: actors.pharmacist }));
}
