import { randomBytes, randomUUID } from 'node:crypto';
import nextEnv from '@next/env';
import { createClient } from '@supabase/supabase-js';

const { loadEnvConfig } = nextEnv;
loadEnvConfig(process.cwd());
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !anonKey || !serviceKey) throw new Error('BOOTSTRAP_CONFIG_MISSING');
if (!url.includes('supabase.co')) throw new Error('BOOTSTRAP_TARGET_NOT_HOSTED_PREVIEW');
const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
const accountId = 'f61d52be-b2b1-459d-8dc9-0397db49c31d';
const runId = 'pharmacy-e2e-' + randomUUID();
const password = () => randomBytes(24).toString('base64url') + 'Aa9!';

async function createActor(role) {
  const email = runId + '-' + role + '@example.invalid';
  const secret = password();
  const created = await admin.auth.admin.createUser({ email, password: secret, email_confirm: true, user_metadata: { synthetic: true, pharmacy_e2e: runId, actor_role: role } });
  if (created.error || !created.data.user) throw new Error('AUTH_CREATE_FAILED:' + (created.error?.code ?? 'unknown'));
  const user = created.data.user;
  const updated = await admin.from('profiles').update({ account_id: accountId, account_role: role === 'pharmacist' ? 'agent' : 'viewer' }).eq('user_id', user.id).select('user_id,account_id,account_role').single();
  if (updated.error || !updated.data) throw new Error('PROFILE_BIND_FAILED:' + (updated.error?.code ?? 'unknown'));
  const client = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const signed = await client.auth.signInWithPassword({ email, password: secret });
  if (signed.error || !signed.data.session) throw new Error('AUTH_SIGNIN_FAILED');
  const identity = await client.auth.getUser();
  if (identity.error || identity.data.user?.id !== user.id) throw new Error('AUTH_IDENTITY_MISMATCH');
  return { userId: user.id, accountId, accountRole: updated.data.account_role, tokenPresent: true, expiresAt: signed.data.session.expires_at ?? null };
}

const seeker = await createActor('seeker');
const pharmacist = await createActor('pharmacist');
console.log(JSON.stringify({ runId, seeker, pharmacist }));
