import type { AiProvider, AiMode } from '../types'

export interface TenantAiConfig {
  accountId: string
  mode: AiMode
  provider: AiProvider
  model: string
  enabled: boolean
}

export function validateTenantAiConfig(
  config: TenantAiConfig,
): TenantAiConfig {
  if (!config.accountId.trim()) {
    throw new Error('AI accountId is required')
  }

  if (!config.model.trim()) {
    throw new Error('AI model is required')
  }

  return config
}
