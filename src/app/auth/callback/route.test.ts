import { beforeEach, describe, expect, it, vi } from 'vitest'

const { auth } = vi.hoisted(() => ({
  auth: {
    exchangeCodeForSession: vi.fn(async (_code: string): Promise<{ error: Error | null }> => ({ error: null })),
    verifyOtp: vi.fn(async (_payload: unknown): Promise<{ error: Error | null }> => ({ error: null })),
  },
}))

vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn(async () => ({ auth })) }))

import { GET } from './route'

describe('GET /auth/callback password recovery', () => {
  beforeEach(() => {
    auth.exchangeCodeForSession.mockReset().mockResolvedValue({ error: null })
    auth.verifyOtp.mockReset().mockResolvedValue({ error: null })
    process.env.ENCRYPTION_KEY = 'cd'.repeat(32)
  })

  it('exchanges the recovery code and redirects to the fixed reset screen', async () => {
    const response = await GET(new Request('https://wacrm-production-4ab2.up.railway.app/auth/callback?code=synthetic-code&next=https%3A%2F%2Fevil.example'))
    expect(auth.exchangeCodeForSession).toHaveBeenCalledWith('synthetic-code')
    expect(response.headers.get('location')).toBe('https://wacrm-production-4ab2.up.railway.app/reset-password')
    expect(response.headers.get('location')).not.toContain('evil.example')
    expect(response.headers.get('set-cookie')).toContain('HttpOnly')
    expect(response.headers.get('set-cookie')).toContain('Path=/api/auth/password-reset')
  })

  it('handles expired links safely and offers a fresh reset request', async () => {
    const response = await GET(new Request('https://wacrm-production-4ab2.up.railway.app/auth/callback?error=access_denied&error_code=otp_expired&error_description=secret-detail&next=https%3A%2F%2Fevil.example'))
    const location = response.headers.get('location') ?? ''
    expect(location).toBe('https://wacrm-production-4ab2.up.railway.app/forgot-password?error=link_expired')
    expect(location).not.toContain('secret-detail')
    expect(location).not.toContain('evil.example')
    expect(auth.exchangeCodeForSession).not.toHaveBeenCalled()
  })

  it('rejects used or invalid codes without disclosing provider errors', async () => {
    auth.exchangeCodeForSession.mockResolvedValueOnce({ error: new Error('synthetic expired code') })
    const response = await GET(new Request('https://wacrm-production-4ab2.up.railway.app/auth/callback?code=used-code'))
    expect(response.headers.get('location')).toBe('https://wacrm-production-4ab2.up.railway.app/forgot-password?error=link_invalid')
  })
})
