import {
  PROVIDER_ONBOARDING_CATEGORIES,
  isProviderType,
  type ProviderType,
} from './provider-type-registry';

export interface PublicProviderEntry {
  providerType: ProviderType;
  source: 'public';
}

export const PUBLIC_PROVIDER_ENTRY_STORAGE_KEY =
  'whatsmedi.public-provider-entry.v1';

/**
 * Public entry values are convenience-only UI hints. They never create an
 * account, provider, tenant, credential, approval, or authorization.
 */
export function publicProviderEntryFromValues(input: {
  providerType?: string | null;
  source?: string | null;
}): PublicProviderEntry | null {
  if (input.source !== 'public' || !isProviderType(input.providerType ?? '')) {
    return null;
  }
  return { providerType: input.providerType as ProviderType, source: 'public' };
}

/** Only the provider workspace is an allowed post-auth public entry target. */
export function publicProviderEntryNextPath(value: string | null): '/provider' {
  return value === '/provider' ? '/provider' : '/provider';
}

export function publicProviderRegistrationHref(
  origin: string,
  providerType: ProviderType
): string {
  const url = new URL('/signup', origin);
  url.searchParams.set('next', '/provider');
  url.searchParams.set('providerType', providerType);
  url.searchParams.set('source', 'public');
  return url.toString();
}

/** Build a category-aware, non-authoritative onboarding destination. */
export function publicCategoryOnboardingHref(origin: string, categorySlug: string): string {
  const url = origin ? new URL('/signup', origin) : new URL('/signup', 'http://whatsmedi.local');
  url.searchParams.set('role', 'provider');
  url.searchParams.set('providerCategory', categorySlug);
  const category = PROVIDER_ONBOARDING_CATEGORIES.find((item) => item.slug === categorySlug);
  if (category?.providerType) {
    url.searchParams.set('providerType', category.providerType);
    url.searchParams.set('source', 'public');
  }
  return origin ? url.toString() : `${url.pathname}${url.search}`;
}

/**
 * A public category may only carry the visitor back to the authenticated
 * provider workspace. It is never an authorization or provisioning claim.
 */
export function publicProviderLoginHref(entry: PublicProviderEntry | null): string {
  return entry ? '/login?next=%2Fprovider' : '/login';
}

export function savePublicProviderEntry(entry: PublicProviderEntry) {
  if (typeof window === 'undefined') return;
  window.sessionStorage.setItem(
    PUBLIC_PROVIDER_ENTRY_STORAGE_KEY,
    JSON.stringify(entry)
  );
}

export function readPublicProviderEntry(): PublicProviderEntry | null {
  if (typeof window === 'undefined') return null;
  try {
    const value = JSON.parse(
      window.sessionStorage.getItem(PUBLIC_PROVIDER_ENTRY_STORAGE_KEY) ?? 'null'
    ) as { providerType?: string; source?: string } | null;
    return publicProviderEntryFromValues(value ?? {});
  } catch {
    return null;
  }
}
