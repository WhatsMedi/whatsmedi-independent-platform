import type { SupabaseClient } from '@supabase/supabase-js'
import { ClinicalAiOrchestrator } from './orchestrator'
import { AiGateway } from '../ai-gateway/gateway'
import { OpenAiAdapter } from '../ai-gateway/providers/openai'
import { GoogleAdapter } from '../ai-gateway/providers/google'
import { AnthropicAdapter } from '../ai-gateway/providers/anthropic'

export interface HealthInformationAiExecutionInput {
  accountId: string
  personId: string
  message: string
  correlationId: string
  authorized: boolean
  context: Record<string, unknown>
}

export interface HealthInformationAiExecutionResult {
  status: 'completed' | 'denied' | 'failed'
  response: string | null
  correlationId: string
  reason?: string
}

export async function executeHealthInformationAi(
  db: SupabaseClient,
  input: HealthInformationAiExecutionInput,
): Promise<HealthInformationAiExecutionResult> {
  const orchestrator = new ClinicalAiOrchestrator(db)

  const gateway = new AiGateway([new OpenAiAdapter(), new GoogleAdapter(), new AnthropicAdapter()])

  return orchestrator.execute({
    request: {
      accountId: input.accountId,
      personId: input.personId,
      message: input.message,
      correlationId: input.correlationId,
    },
    context: {
      personId: input.personId,
      authorized: input.authorized,
      context: input.context,
    },
    gateway,
    managedKeys: {
      openai: process.env.OPENAI_API_KEY ?? '',
      google: process.env.GOOGLE_API_KEY ?? '',
      anthropic: process.env.ANTHROPIC_API_KEY ?? '',
    },
  })
}
