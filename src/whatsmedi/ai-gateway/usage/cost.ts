
export interface AiPricing {
  inputPerMillion: number
  outputPerMillion: number
}

const PRICING: Record<string, AiPricing> = {
  'gpt-5.6': {
    inputPerMillion: 0,
    outputPerMillion: 0,
  },
  'gemini-2.5-flash': {
    inputPerMillion: 0,
    outputPerMillion: 0,
  },
  // Pricing is intentionally zero until an approved commercial rate card is configured.
  'claude-3-5-sonnet-latest': {
    inputPerMillion: 0,
    outputPerMillion: 0,
  },
}

export function estimateAiCost(
  model: string,
  promptTokens: number,
  completionTokens: number,
): number | null {
  const pricing = PRICING[model]

  if (!pricing) {
    return null
  }

  return (
    (promptTokens / 1_000_000) * pricing.inputPerMillion +
    (completionTokens / 1_000_000) * pricing.outputPerMillion
  )
}

export function supportedPricingModels(): string[] {
  return Object.keys(PRICING)
}
