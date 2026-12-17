/** Shared deployment boundary for synthetic WPN private APIs only.
 * Do not extend this helper to production or real credentials without a
 * separately approved and tested authorization/deployment contract.
 */
export function isPrivatePharmacyPreviewConfigured(
  env: Readonly<Record<string, string | undefined>>,
  requireCredentialFixtures: boolean,
): boolean {
  if (env.VERCEL_ENV !== 'preview' ||
      env.WHATSMEDI_WPN_PRIVATE_DRAFTS_ENABLED !== 'true' ||
      (requireCredentialFixtures && env.WHATSMEDI_WPN_CREDENTIAL_FIXTURES_ENABLED !== 'true') ||
      env.NEXT_PUBLIC_SUPABASE_URL !== 'https://kcwfjvyjpypysxqznqnc.supabase.co' ||
      !env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
      !env.WHATSMEDI_WPN_PRIVATE_ORIGIN) return false;
  try {
    const raw = env.WHATSMEDI_WPN_PRIVATE_ORIGIN;
    const url = new URL(raw);
    return url.protocol === 'https:' && !url.username && !url.password &&
      (raw === url.origin || raw === url.origin + '/');
  } catch {
    return false;
  }
}
