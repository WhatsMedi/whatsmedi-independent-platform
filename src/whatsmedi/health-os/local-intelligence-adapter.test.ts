import { describe, expect, it } from 'vitest'
import { DeterministicLocalIntelligenceAdapter } from './local-intelligence-adapter'

describe('local intelligence adapter', () => {
  it('normalizes near-me phrases without granting healthcare authority', async () => {
    const result = await new DeterministicLocalIntelligenceAdapter().resolve({ phrase: 'mere paas lab', locality: 'Greater Noida West', city: 'Greater Noida', serviceCategory: 'DIAGNOSTICS' })
    expect(result.normalizedPlace).toBe('Greater Noida West, Greater Noida')
    expect(result.verificationStatus).toBe('UNVERIFIED')
    expect(result.publicPlaceCandidates).toEqual([])
  })
})
