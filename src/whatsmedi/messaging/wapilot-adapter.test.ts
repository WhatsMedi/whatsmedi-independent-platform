import { describe, expect, it } from 'vitest'
import { createWaPilotAdapter, UnconfiguredWaPilotAdapter } from './wapilot-adapter'

describe('WaPilot boundary', () => {
  it('fails closed without making an external messaging call', async () => {
    await expect(new UnconfiguredWaPilotAdapter().deliver({
      tenantId: 'synthetic-tenant',
      conversationId: 'synthetic-conversation',
      recipient: '+10000000000',
      body: 'synthetic only',
      idempotencyKey: 'synthetic-message-1',
    })).resolves.toEqual({ status: 'unavailable', provider: 'wapilot', reason: 'not_configured' })
  })

  it('keeps the adapter unavailable even when unverified provider settings exist', async () => {
    const previous = process.env.WAPILOT_CONTRACT_VERSION
    process.env.WAPILOT_CONTRACT_VERSION = 'unverified'
    try {
      await expect(createWaPilotAdapter().deliver({
        tenantId: 'tenant', conversationId: 'conversation', recipient: '+910000000000', body: 'synthetic', idempotencyKey: 'key',
      })).resolves.toMatchObject({ status: 'unavailable', provider: 'wapilot' })
    } finally {
      if (previous === undefined) delete process.env.WAPILOT_CONTRACT_VERSION
      else process.env.WAPILOT_CONTRACT_VERSION = previous
    }
  })
})
