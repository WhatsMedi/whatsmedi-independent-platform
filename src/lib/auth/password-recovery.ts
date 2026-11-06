import { assertWhatsMediOrigin } from '@/lib/independent-runtime'

const CALLBACK_PATH = '/auth/callback'

export function getPasswordRecoveryBaseUrl(
  requestOrigin: string,
  options: { nodeEnv: string; siteUrl?: string },
): string {
  const configured = options.nodeEnv === 'production' ? options.siteUrl?.trim() : undefined
  if (options.nodeEnv === 'production' && !configured) {
    throw new Error('production_site_url_missing')
  }

  const url = new URL(configured || requestOrigin)
  if (url.protocol !== 'https:' && !(options.nodeEnv !== 'production' && url.protocol === 'http:')) {
    throw new Error('invalid_recovery_origin')
  }
  if (url.username || url.password) throw new Error('invalid_recovery_origin')
  return assertWhatsMediOrigin(url.origin)
}

export function getPasswordRecoveryRedirectUrl(
  requestOrigin: string,
  options: { nodeEnv: string; siteUrl?: string },
): string {
  const baseUrl = getPasswordRecoveryBaseUrl(requestOrigin, options)
  return new URL(CALLBACK_PATH, baseUrl).toString()
}

/** Only fixed local destinations are allowed; user-supplied `next` is ignored. */
export function getPasswordRecoveryDestination(
  baseUrl: string,
  outcome: 'reset' | 'expired' | 'invalid',
): string {
  const url = new URL(outcome === 'reset' ? '/reset-password' : '/forgot-password', baseUrl)
  if (outcome === 'expired') url.searchParams.set('error', 'link_expired')
  if (outcome === 'invalid') url.searchParams.set('error', 'link_invalid')
  return url.toString()
}
