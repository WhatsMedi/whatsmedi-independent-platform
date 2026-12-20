export const PHARMACY_SETUP_PATH = '/provider?providerType=PHARMACY&source=public';
export const pharmacySetupSignInHref = () => `/login?next=${encodeURIComponent(PHARMACY_SETUP_PATH)}`;

const destinations = new Set([
  PHARMACY_SETUP_PATH,
  '/pharmacy/request', '/pharmacy/orders', '/pharmacy/refill',
  '/pharmacy/partner', '/pharmacy/partner/requests',
  '/provider/services', '/provider/health-map',
  '/dashboard', '/inbox', '/contacts', '/pipelines', '/broadcasts', '/automations', '/settings',
  '/provider', '/provider/handoff', '/provider/patients',
  '/provider/appointments', '/provider/follow-ups', '/seekers', '/ai-platform',
  '/whatsmedi-ai', '/whatsmedi-ai?view=Today', '/whatsmedi-ai?view=Next',
  '/whatsmedi-ai?view=My%20Health', '/whatsmedi-ai?view=My%20Care',
]);

/** Exact local destinations only; never navigate to an arbitrary return URL. */
export function loginDestination(next: string | null, invite: string | null): string {
  if (invite) return `/join/${encodeURIComponent(invite)}`;
  return next && destinations.has(next) ? next : '/whatsmedi-ai?view=Today';
}

export function isProviderLoginDestination(next: string | null): boolean {
  const destination = loginDestination(next, null);
  return destination.startsWith('/provider') || destination.startsWith('/pharmacy/partner');
}

export function signupDestination(next: string | null, invite: string | null): string {
  if (invite) return `/signup?invite=${encodeURIComponent(invite)}`;
  const destination = loginDestination(next, null);
  if (!next || !destinations.has(next)) return '/signup';
  const role = isProviderLoginDestination(next) ? 'provider' : 'seeker';
  return `/signup?role=${role}&next=${encodeURIComponent(destination)}`;
}

export function continuitySignInHref(filter?: 'now' | 'next'): string {
  const destination = filter
    ? `/whatsmedi-ai?view=${filter === 'now' ? 'Today' : 'Next'}`
    : '/seekers';
  return `/login?next=${encodeURIComponent(destination)}`;
}
