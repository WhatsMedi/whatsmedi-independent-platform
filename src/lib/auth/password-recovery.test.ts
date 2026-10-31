import { afterEach, describe, expect, it } from 'vitest'
import { getPasswordRecoveryDestination, getPasswordRecoveryRedirectUrl } from './password-recovery'
import { createPasswordRecoveryMarker, isValidPasswordRecoveryMarker } from './password-recovery-marker'

const ORIGINAL_KEY = process.env.ENCRYPTION_KEY

afterEach(() => {
  if (ORIGINAL_KEY === undefined) delete process.env.ENCRYPTION_KEY
  else process.env.ENCRYPTION_KEY = ORIGINAL_KEY
})

describe('password recovery URLs and marker', () => {
  it('uses the canonical production callback even if the request origin is localhost', () => {
    expect(getPasswordRecoveryRedirectUrl('http://localhost:3000', {
      nodeEnv: 'production',
      siteUrl: 'https://wacrm-production-4ab2.up.railway.app',
    })).toBe('https://wacrm-production-4ab2.up.railway.app/auth/callback')
  })

  it('preserves localhost callback URLs in local development', () => {
    expect(getPasswordRecoveryRedirectUrl('http://localhost:3000', { nodeEnv: 'development' }))
      .toBe('http://localhost:3000/auth/callback')
  })

  it('requires an HTTPS production site URL', () => {
    expect(() => getPasswordRecoveryRedirectUrl('https://example.test', {
      nodeEnv: 'production',
      siteUrl: 'http://localhost:3000',
    })).toThrow('invalid_recovery_origin')
  })

  it('keeps callback destinations fixed and ignores arbitrary external next URLs', () => {
    expect(getPasswordRecoveryDestination('https://wacrm-production-4ab2.up.railway.app', 'reset'))
      .toBe('https://wacrm-production-4ab2.up.railway.app/reset-password')
    expect(getPasswordRecoveryDestination('https://wacrm-production-4ab2.up.railway.app', 'expired'))
      .toBe('https://wacrm-production-4ab2.up.railway.app/forgot-password?error=link_expired')
  })

  it('signs short-lived recovery markers and rejects expired or forged markers', () => {
    process.env.ENCRYPTION_KEY = 'ab'.repeat(32)
    const now = Date.now()
    const marker = createPasswordRecoveryMarker(now)
    expect(isValidPasswordRecoveryMarker(marker, now + 9 * 60 * 1000)).toBe(true)
    expect(isValidPasswordRecoveryMarker(marker, now + 11 * 60 * 1000)).toBe(false)
    expect(isValidPasswordRecoveryMarker(`${marker}x`, now)).toBe(false)
  })
})
