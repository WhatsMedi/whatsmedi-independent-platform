import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { adminState, requireRole, verifyPhoneNumber } = vi.hoisted(() => ({
  adminState: {
    config: { id: 'cfg-1', phone_number_id: '123456', updated_at: '2026-10-05T00:00:00.000Z' } as Record<string, unknown> | null,
    updatePayload: null as Record<string, unknown> | null,
    updateCalls: 0,
  },
  requireRole: vi.fn(async () => ({ accountId: 'acct-1', userId: 'user-1' })),
  verifyPhoneNumber: vi.fn(async () => ({ verified_name: 'Synthetic Test Number' })),
}))

vi.mock('@/lib/auth/account', () => ({ requireRole, toErrorResponse: vi.fn() }))
vi.mock('@/lib/whatsapp/meta-api', () => ({ verifyPhoneNumber }))
vi.mock('@supabase/supabase-js', () => ({
  createClient: vi.fn(() => ({
    from: vi.fn(() => {
      const builder: Record<string, unknown> = {}
      builder.select = vi.fn(() => builder)
      builder.eq = vi.fn(() => builder)
      builder.maybeSingle = vi.fn(async () => ({ data: adminState.config, error: null }))
      builder.update = vi.fn((payload: Record<string, unknown>) => {
        adminState.updatePayload = payload
        adminState.updateCalls += 1
        return builder
      })
      builder.then = (resolve: (value: unknown) => unknown) =>
        resolve({ data: { id: 'cfg-1' }, error: null })
      return builder
    }),
  })),
}))

import { decryptWithActiveKey } from '@/lib/whatsapp/encryption'
import { PATCH } from './route'

const ORIGINAL_KEY = process.env.ENCRYPTION_KEY
const ACCESS_TOKEN = 'synthetic-meta-access-token'
const VERIFY_TOKEN = 'synthetic-webhook-verify-token'

function request(body: Record<string, unknown>) {
  return new Request('https://example.test/api/whatsapp/config/recover', {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', 'x-request-id': 'request-test-1' },
    body: JSON.stringify(body),
  })
}

describe('PATCH /api/whatsapp/config/recover', () => {
  beforeEach(() => {
    process.env.ENCRYPTION_KEY = 'ab'.repeat(32)
    adminState.config = { id: 'cfg-1', phone_number_id: '123456', updated_at: '2026-10-05T00:00:00.000Z' }
    adminState.updatePayload = null
    adminState.updateCalls = 0
    verifyPhoneNumber.mockResolvedValue({ verified_name: 'Synthetic Test Number' })
  })

  afterEach(() => {
    if (ORIGINAL_KEY === undefined) delete process.env.ENCRYPTION_KEY
    else process.env.ENCRYPTION_KEY = ORIGINAL_KEY
  })

  it('Meta-validates, encrypts and round-trip verifies both values, updating only credential columns', async () => {
    const log = vi.spyOn(console, 'info').mockImplementation(() => undefined)
    const response = await PATCH(request({ access_token: ACCESS_TOKEN, verify_token: VERIFY_TOKEN }))
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body).toEqual({ success: true, encryption_verified: true })
    expect(verifyPhoneNumber).toHaveBeenCalledWith({ phoneNumberId: '123456', accessToken: ACCESS_TOKEN })
    expect(adminState.updateCalls).toBe(1)
    expect(Object.keys(adminState.updatePayload ?? {}).sort()).toEqual(['access_token', 'updated_at', 'verify_token'])
    expect(decryptWithActiveKey(String(adminState.updatePayload?.access_token))).toBe(ACCESS_TOKEN)
    expect(decryptWithActiveKey(String(adminState.updatePayload?.verify_token))).toBe(VERIFY_TOKEN)
    expect(log.mock.calls.flat().join(' ')).not.toContain(ACCESS_TOKEN)
    expect(log.mock.calls.flat().join(' ')).not.toContain(VERIFY_TOKEN)
    log.mockRestore()
  })

  it('does not write credentials when Meta rejects the access token', async () => {
    verifyPhoneNumber.mockRejectedValueOnce(new Error('synthetic provider rejection'))
    const response = await PATCH(request({ access_token: ACCESS_TOKEN, verify_token: VERIFY_TOKEN }))
    expect(response.status).toBe(500)
    expect(adminState.updateCalls).toBe(0)
  })

  it('requires both replacement credentials before reading or writing the row', async () => {
    const response = await PATCH(request({ access_token: ACCESS_TOKEN }))
    expect(response.status).toBe(400)
    expect(verifyPhoneNumber).not.toHaveBeenCalled()
    expect(adminState.updateCalls).toBe(0)
  })
})
