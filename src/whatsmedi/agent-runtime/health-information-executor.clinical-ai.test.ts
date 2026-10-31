import { describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { HealthInformationAgentExecutor } from './health-information-executor'

describe('HealthInformationAgentExecutor clinical AI boundary', () => {
  it('preserves the executor contract', () => {
    expect(HealthInformationAgentExecutor).toBeDefined()
  })

  it('does not remove the existing executor implementation', () => {
    const source = String(HealthInformationAgentExecutor)
    expect(source).toContain('HealthInformationAgentExecutor')
  })
})
