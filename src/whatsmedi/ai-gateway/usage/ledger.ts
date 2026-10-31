import type { AiUsage } from '../types'
import { estimateAiCost } from './cost'

export interface AiUsageLedgerInput {
  accountId: string
  correlationId: string
  provider: import('../types').AiProvider
  mode: 'managed' | 'byo'
  model: string
  usage: AiUsage | null
  status: 'completed' | 'failed'
}

export interface AiUsageLedgerRecord {
  accountId: string
  correlationId: string
  provider: import('../types').AiProvider
  mode: 'managed' | 'byo'
  model: string
  promptTokens: number
  completionTokens: number
  totalTokens: number
  estimatedCost: number | null
  currency: 'USD'
  status: 'completed' | 'failed'
}

export function createUsageLedgerRecord(
  input: AiUsageLedgerInput,
): AiUsageLedgerRecord {
  const usage = input.usage

  const promptTokens = usage?.promptTokens ?? 0
  const completionTokens = usage?.completionTokens ?? 0
  const totalTokens =
    usage?.totalTokens ?? promptTokens + completionTokens

  return {
    accountId: input.accountId,
    correlationId: input.correlationId,
    provider: input.provider,
    mode: input.mode,
    model: input.model,
    promptTokens,
    completionTokens,
    totalTokens,
    estimatedCost: estimateAiCost(
      input.model,
      promptTokens,
      completionTokens,
    ),
    currency: 'USD',
    status: input.status,
  }
}
