import { describe, expect, it } from 'vitest'
import { estimateAiCost, supportedPricingModels } from './cost'

describe('AI cost calculation', () => {
  it('returns null for unknown pricing', () => {
    expect(estimateAiCost('unknown-model', 100, 50)).toBeNull()
  })

  it('returns a numeric estimate for configured models', () => {
    expect(
      estimateAiCost(
        'gpt-5.6',
        1000,
        500,
      ),
    ).toBeTypeOf('number')
  })

  it('exposes configured pricing models', () => {
    expect(supportedPricingModels()).toContain('gpt-5.6')
    expect(supportedPricingModels()).toContain('gemini-2.5-flash')
    expect(supportedPricingModels()).toContain('claude-3-5-sonnet-latest')
  })
})
