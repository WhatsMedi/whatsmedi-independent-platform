import { describe, expect, it } from 'vitest'
import { UnconfiguredWaPilotAdapter } from './wapilot-adapter'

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
})
