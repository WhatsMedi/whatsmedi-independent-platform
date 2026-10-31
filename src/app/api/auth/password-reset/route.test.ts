import { beforeEach, describe, expect, it, vi } from 'vitest'

const { auth, cookieState } = vi.hoisted(() => ({
  auth: {
    getUser: vi.fn(async () => ({ data: { user: { id: 'user-1' } }, error: null })),
    updateUser: vi.fn(async () => ({ data: { user: { id: 'user-1' } }, error: null })),
  },
  cookieState: { value: '' as string | undefined },
}))

vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn(async () => ({ auth })) }))
vi.mock('next/headers', () => ({ cookies: vi.fn(async () => ({ get: () => ({ value: cookieState.value }) })) }))

import { createPasswordRecoveryMarker } from '@/lib/auth/password-recovery-marker'
import { GET, POST } from './route'

function request(method: 'GET' | 'POST', body?: unknown, origin = 'https://wacrm-production-4ab2.up.railway.app') {
  return new Request('https://wacrm-production-4ab2.up.railway.app/api/auth/password-reset', {
    method,
    headers: { origin, ...(body ? { 'content-type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  })
}

describe('/api/auth/password-reset', () => {
  beforeEach(() => {
    process.env.ENCRYPTION_KEY = 'ef'.repeat(32)
    process.env.NEXT_PUBLIC_SITE_URL = 'https://wacrm-production-4ab2.up.railway.app'
    cookieState.value = createPasswordRecoveryMarker()
    auth.getUser.mockReset().mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null })
    auth.updateUser.mockReset().mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null })
  })

  it('reports a valid recovery session', async () => {
    const response = await GET(request('GET'))
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ ready: true })
  })

  it('updates the password for a valid recovery session and clears its marker', async () => {
    const response = await POST(request('POST', { password: 'synthetic-new-password' }))
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ success: true })
    expect(auth.updateUser).toHaveBeenCalledWith({ password: 'synthetic-new-password' })
    expect(response.headers.get('set-cookie')).toContain('Max-Age=0')
  })

  it('rejects expired or used recovery markers', async () => {
    cookieState.value = undefined
    const response = await GET(request('GET'))
    expect(response.status).toBe(401)
    expect(auth.getUser).not.toHaveBeenCalled()
  })

  it('rejects cross-origin password changes', async () => {
    const response = await POST(request('POST', { password: 'synthetic-new-password' }, 'https://evil.example'))
    expect(response.status).toBe(401)
    expect(auth.updateUser).not.toHaveBeenCalled()
  })
})
