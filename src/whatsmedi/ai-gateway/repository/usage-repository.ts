import type { SupabaseClient } from '@supabase/supabase-js'
import type { AiUsageLedgerRecord } from '../usage/ledger'

export class SupabaseAiUsageRepository {
  constructor(private readonly db: SupabaseClient) {}

  async recordUsage(record: AiUsageLedgerRecord): Promise<void> {
    const { error } = await this.db
      .from('whatsmedi_ai_usage')
      .insert({
        account_id: record.accountId,
        correlation_id: record.correlationId,
        provider: record.provider,
        mode: record.mode,
        model: record.model,
        prompt_tokens: record.promptTokens,
        completion_tokens: record.completionTokens,
        total_tokens: record.totalTokens,
        estimated_cost: record.estimatedCost,
        currency: record.currency,
        status: record.status,
      })

    if (error) {
      throw new Error(`AI usage write failed: ${error.message}`)
    }
  }

  async recordAudit(input: {
    accountId: string
    correlationId?: string
    action: string
    provider?: string
    mode?: string
    model?: string
    metadata?: Record<string, unknown>
  }): Promise<void> {
    const { error } = await this.db
      .from('whatsmedi_ai_audit')
      .insert({
        account_id: input.accountId,
        correlation_id: input.correlationId ?? null,
        action: input.action,
        provider: input.provider ?? null,
        mode: input.mode ?? null,
        model: input.model ?? null,
        metadata: input.metadata ?? {},
      })

    if (error) {
      throw new Error(`AI audit write failed: ${error.message}`)
    }
  }
}
