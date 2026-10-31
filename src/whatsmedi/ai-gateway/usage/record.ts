import type { AiUsage } from '../types'

export interface AiUsageRecord {
  accountId: string
  provider: string
  model: string
  mode: 'managed' | 'byo'
  correlationId: string
  usage: AiUsage | null
  createdAt: string
}

export function createAiUsageRecord(input: Omit<AiUsageRecord, 'createdAt'>): AiUsageRecord {
  return {
    ...input,
    createdAt: new Date().toISOString(),
  }
}
