import { describe, expect, it } from 'vitest'
import { createUsageLedgerRecord } from './ledger'

describe('AI usage ledger', () => {
  it('normalizes provider usage into a ledger record', () => {
    const record = createUsageLedgerRecord({
      accountId: 'account-1',
      correlationId: 'correlation-1',
      provider: 'openai',
      mode: 'managed',
      model: 'gpt-5.6',
      usage: {
        promptTokens: 100,
        completionTokens: 40,
        totalTokens: 140,
      },
      status: 'completed',
    })

    expect(record.accountId).toBe('account-1')
    expect(record.totalTokens).toBe(140)
    expect(record.promptTokens).toBe(100)
    expect(record.completionTokens).toBe(40)
    expect(record.status).toBe('completed')
  })

  it('handles providers without usage metadata', () => {
    const record = createUsageLedgerRecord({
      accountId: 'account-1',
      correlationId: 'correlation-2',
      provider: 'google',
      mode: 'byo',
      model: 'gemini-2.5-flash',
      usage: null,
      status: 'completed',
    })

    expect(record.totalTokens).toBe(0)
    expect(record.estimatedCost).toBe(0)
  })
})
