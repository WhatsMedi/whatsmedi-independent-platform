import { describe, expect, it } from 'vitest'
import { readWaPilotConfig } from './wapilot-config'

describe('WAPilot configuration gate', () => {
  it('fails closed when no provider configuration exists', () => {
    expect(readWaPilotConfig({})).toEqual({ status: 'unavailable', reason: 'not_configured' })
  })

  it('rejects public/client credentials', () => {
    expect(readWaPilotConfig({ NEXT_PUBLIC_WAPILOT_API_TOKEN: 'not-a-server-secret' })).toEqual({
      status: 'unavailable',
      reason: 'contract_unverified',
    })
  })

  it('requires an explicitly verified vendor contract', () => {
    expect(
      readWaPilotConfig({
        WAPILOT_API_BASE_URL: 'https://api.example.invalid',
        WAPILOT_API_TOKEN: 'token',
        WAPILOT_WEBHOOK_SECRET: 'secret',
        WAPILOT_ACCOUNT_ID: 'account',
        WAPILOT_TEST_RECIPIENT: '+910000000000',
        WAPILOT_CONTRACT_VERSION: 'unverified',
      }),
    ).toEqual({ status: 'unavailable', reason: 'contract_unverified' })
  })

  it('accepts only complete HTTPS configuration after verification', () => {
    const result = readWaPilotConfig({
      WAPILOT_API_BASE_URL: 'https://api.example.invalid/v1',
      WAPILOT_API_TOKEN: 'token',
      WAPILOT_WEBHOOK_SECRET: 'secret',
      WAPILOT_ACCOUNT_ID: 'account',
      WAPILOT_TEST_RECIPIENT: '+910000000000',
      WAPILOT_CONTRACT_VERSION: 'verified',
    })
    expect(result).toMatchObject({ status: 'configured', config: { apiBaseUrl: 'https://api.example.invalid' } })
  })
})
