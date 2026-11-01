import { describe, expect, it } from 'vitest'
import { PROVIDER_CATEGORY_SPO_CONTRACTS, PROVIDER_SPO_CONTRACT, SEEKER_SPO_CONTRACTS } from './structure-process-outcome'

describe('structure → process → outcome contracts', () => {
  it('keeps provider and seeker journeys mapped to real routes', () => {
    expect(PROVIDER_CATEGORY_SPO_CONTRACTS).toHaveLength(14)
    expect(SEEKER_SPO_CONTRACTS).toHaveLength(8)
    expect(PROVIDER_CATEGORY_SPO_CONTRACTS.every((item) => item.route.startsWith('/providers/'))).toBe(true)
    expect(SEEKER_SPO_CONTRACTS.every((item) => item.route.startsWith('/seekers/'))).toBe(true)
  })

  it('requires a process, evidence, status and a real next action', () => {
    for (const item of [PROVIDER_SPO_CONTRACT, ...PROVIDER_CATEGORY_SPO_CONTRACTS, ...SEEKER_SPO_CONTRACTS]) {
      expect(item.process.length).toBeGreaterThan(0)
      expect(item.evidence.length).toBeGreaterThan(0)
      expect(item.status.length).toBeGreaterThan(0)
      expect(item.nextAction.href.startsWith('/')).toBe(true)
    }
  })
})
