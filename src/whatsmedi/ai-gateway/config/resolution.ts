import type { AiProvider, AiMode } from '../types'

export interface TenantAiSecret {
  accountId: string
  provider: AiProvider
  mode: AiMode
  encryptedApiKey: string
  createdAt: string
  updatedAt: string
}

export interface TenantAiConfigRecord {
  accountId: string
  enabled: boolean
  mode: AiMode
  provider: AiProvider
  model: string
  secret?: TenantAiSecret
  updatedAt: string
}

export function resolveAiMode(
  config: TenantAiConfigRecord,
): 'managed' | 'byo' {
  if (!config.enabled) {
    throw new Error('AI is disabled for this account')
  }

  return config.mode
}

export function resolveApiKey(
  config: TenantAiConfigRecord,
  managedKey?: string,
): string {
  if (config.mode === 'managed') {
    if (!managedKey?.trim()) {
      throw new Error('Managed AI is not configured')
    }

    return managedKey
  }

  if (!config.secret?.encryptedApiKey) {
    throw new Error('BYO AI key is not configured')
  }

  return config.secret.encryptedApiKey
}
