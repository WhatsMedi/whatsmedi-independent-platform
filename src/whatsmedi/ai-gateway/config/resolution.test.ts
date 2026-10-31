import { describe, expect, it } from 'vitest'
import {
  resolveAiMode,
  resolveApiKey,
} from './resolution'

describe('AI tenant resolution', () => {
  it('resolves managed AI', () => {
    const config = {
      accountId: 'account-1',
      enabled: true,
      mode: 'managed' as const,
      provider: 'openai' as const,
      model: 'gpt-5.6',
      updatedAt: new Date().toISOString(),
    }

    expect(resolveAiMode(config)).toBe('managed')
    expect(resolveApiKey(config, 'managed-secret')).toBe('managed-secret')
  })

  it('requires a managed key', () => {
    const config = {
      accountId: 'account-1',
      enabled: true,
      mode: 'managed' as const,
      provider: 'openai' as const,
      model: 'gpt-5.6',
      updatedAt: new Date().toISOString(),
    }

    expect(() => resolveApiKey(config)).toThrow()
  })

  it('requires BYO configuration', () => {
    const config = {
      accountId: 'account-1',
      enabled: true,
      mode: 'byo' as const,
      provider: 'google' as const,
      model: 'gemini-2.5-flash',
      updatedAt: new Date().toISOString(),
    }

    expect(() => resolveApiKey(config)).toThrow()
  })
})
