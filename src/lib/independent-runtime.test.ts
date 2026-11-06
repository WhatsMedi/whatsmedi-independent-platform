import { describe, expect, it } from 'vitest'
import { assertIndependentRuntime, assertWhatsMediOrigin } from './independent-runtime'

describe('independent runtime boundary', () => {
  it('allows WhatsMedi-owned configuration', () => {
    expect(() => assertIndependentRuntime({ NEXT_PUBLIC_SITE_URL: 'https://preview.example' } as unknown as NodeJS.ProcessEnv)).not.toThrow()
  })

  it('rejects legacy WACRM connection settings', () => {
    expect(() => assertIndependentRuntime({ WACRM_BASE_URL: 'https://legacy.example' } as unknown as NodeJS.ProcessEnv)).toThrow(
      /forbids WACRM configuration/,
    )
  })

  it('rejects legacy WACRM link origins', () => {
    expect(() => assertWhatsMediOrigin('https://wacrm-production.example')).toThrow(/forbids legacy external origins/)
    expect(assertWhatsMediOrigin('https://whatsmedi.example')).toBe('https://whatsmedi.example')
  })
})
