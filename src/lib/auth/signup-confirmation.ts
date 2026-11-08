import { loginDestination } from './login-destination';

export function signupConfirmationUrl(origin: string, next: string | null, invite: string | null): string {
  const url = new URL('/auth/confirm', origin);
  if (invite) url.searchParams.set('invite', invite);
  else url.searchParams.set('next', loginDestination(next, null));
  return url.toString();
}
