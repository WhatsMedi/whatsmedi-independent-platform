import type { SupabaseClient } from '@supabase/supabase-js';

/** Generic native session capability; no industry schema probes or fixture bypass. */
export async function requireSessionAssurance(session: SupabaseClient) {
  const { data, error } = await session.auth.mfa.getAuthenticatorAssuranceLevel();
  if (error || data?.currentLevel !== 'aal2') {
    throw Object.assign(new Error('Second-factor assurance required'), { code: '42501' });
  }
}

export async function requireAdminMfa(session: SupabaseClient, role: string) {
  if (['admin', 'owner'].includes(role)) await requireSessionAssurance(session);
}
