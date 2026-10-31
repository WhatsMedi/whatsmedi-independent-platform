import type { SupabaseClient } from '@supabase/supabase-js'
import type { AiProvider, AiMode } from '../types'

export interface StoredTenantAiConfig {
  accountId: string
  enabled: boolean
  mode: AiMode
  provider: AiProvider
  model: string
  encryptedApiKey: string | null
  monthlyTokenLimit: number | null
  monthlyCostLimit: number | null
  createdAt: string
  updatedAt: string
}

export interface CreateTenantAiConfigInput {
  accountId: string
  enabled: boolean
  mode: AiMode
  provider: AiProvider
  model: string
  encryptedApiKey?: string | null
  monthlyTokenLimit?: number | null
  monthlyCostLimit?: number | null
}

function mapConfig(row: Record<string, unknown>): StoredTenantAiConfig {
  return {
    accountId: String(row.account_id),
    enabled: Boolean(row.enabled),
    mode: row.mode as AiMode,
    provider: row.provider as AiProvider,
    model: String(row.model),
    encryptedApiKey:
      typeof row.encrypted_api_key === 'string'
        ? row.encrypted_api_key
        : null,
    monthlyTokenLimit:
      typeof row.monthly_token_limit === 'number'
        ? row.monthly_token_limit
        : null,
    monthlyCostLimit:
      typeof row.monthly_cost_limit === 'number'
        ? row.monthly_cost_limit
        : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  }
}

export class SupabaseAiConfigRepository {
  constructor(private readonly db: SupabaseClient) {}

  async get(accountId: string): Promise<StoredTenantAiConfig | null> {
    const { data, error } = await this.db
      .from('whatsmedi_ai_config')
      .select('*')
      .eq('account_id', accountId)
      .maybeSingle()

    if (error) {
      throw new Error(`AI config read failed: ${error.message}`)
    }

    return data ? mapConfig(data as Record<string, unknown>) : null
  }

  async upsert(
    input: CreateTenantAiConfigInput,
  ): Promise<StoredTenantAiConfig> {
    const { data, error } = await this.db
      .from('whatsmedi_ai_config')
      .upsert(
        {
          account_id: input.accountId,
          enabled: input.enabled,
          mode: input.mode,
          provider: input.provider,
          model: input.model,
          encrypted_api_key: input.encryptedApiKey ?? null,
          monthly_token_limit: input.monthlyTokenLimit ?? null,
          monthly_cost_limit: input.monthlyCostLimit ?? null,
        },
        { onConflict: 'account_id' },
      )
      .select('*')
      .single()

    if (error) {
      throw new Error(`AI config write failed: ${error.message}`)
    }

    return mapConfig(data as Record<string, unknown>)
  }
}
