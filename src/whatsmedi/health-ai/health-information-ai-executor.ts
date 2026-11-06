import type { SupabaseClient } from '@supabase/supabase-js'
import { ClinicalAiOrchestrator } from './orchestrator'
import { AiGateway } from '../ai-gateway/gateway'
import { OpenAiAdapter } from '../ai-gateway/providers/openai'
import { GoogleAdapter } from '../ai-gateway/providers/google'
import type { HealthContext } from '../health-context/types'

export interface HealthInformationAiExecutionInput {
  accountId: string
  personId: string
  message: string
  correlationId: string
  /** Obtained only through HealthContextService; raw caller booleans are invalid. */
  healthContext: HealthContext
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

  const gateway = new AiGateway([new OpenAiAdapter(), new GoogleAdapter()])

  return orchestrator.execute({
    request: {
      accountId: input.accountId,
      personId: input.personId,
      message: input.message,
      correlationId: input.correlationId,
    },
    context: input.healthContext,
    gateway,
    managedKeys: {
      openai: process.env.OPENAI_API_KEY ?? '',
      google: process.env.GOOGLE_API_KEY ?? '',
    },
  })
}
