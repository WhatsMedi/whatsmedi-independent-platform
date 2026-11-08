import { loginDestination } from './login-destination'
export type SocialProvider = 'google' | 'facebook'
export function socialCallbackUrl(origin: string, next: string | null, invite: string | null): string {
  const url = new URL('/auth/social', origin)
  if (invite) url.searchParams.set('invite', invite)
  else url.searchParams.set('next', loginDestination(next, null))
  return url.toString()
}
export function displayName(value: unknown): string | null {
  return typeof value === 'string' && value.trim() && value.trim().length <= 120 ? value.trim() : null
}
