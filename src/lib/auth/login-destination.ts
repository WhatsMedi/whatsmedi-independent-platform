const destinations = new Set([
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
  return loginDestination(next, null).startsWith('/provider');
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
