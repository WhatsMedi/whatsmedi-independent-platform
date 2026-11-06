import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1']);

export function assertLocalSupabaseUrl(value: string): URL {
  const url = new URL(value);
  if (url.protocol !== 'http:' || !LOCAL_HOSTS.has(url.hostname)) {
    throw new Error('LOCAL_ONLY_GUARD: Supabase URL must be an http localhost endpoint');
  }
  return url;
}

export function createLocalSupabaseAdminClient(env: NodeJS.ProcessEnv = process.env): SupabaseClient {
  const url = env.SUPABASE_URL ?? env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) throw new Error('LOCAL_AUTH_FIXTURE_CONFIG: local URL and service-role key are required');
  assertLocalSupabaseUrl(url);
  return createClient(url, serviceRoleKey, { auth: { autoRefreshToken: false, persistSession: false } });
}

export async function createLocalSyntheticAuthUser(
  admin: SupabaseClient,
  input: { email: string; password: string; phone?: string },
) {
  if (!input.email.endsWith('@test.invalid')) throw new Error('LOCAL_AUTH_FIXTURE_IDENTITY: synthetic email required');
  const { data, error } = await admin.auth.admin.createUser({
    email: input.email,
    password: input.password,
    ...(input.phone ? { phone: input.phone, phone_confirm: true } : {}),
    email_confirm: true,
  });
  if (error || !data.user) throw new Error(`LOCAL_AUTH_FIXTURE_AUTH_ADMIN: ${error?.message ?? 'user creation failed'}`);
  return { authUserId: data.user.id };
}
