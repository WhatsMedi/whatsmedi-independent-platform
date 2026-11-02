import type { SupabaseClient } from '@supabase/supabase-js'
import type {
  AgentModel,
  AgentModelRequest,
  AgentModelResponse,
} from '../agent-runtime/model'
import { ClinicalAiOrchestrator } from './orchestrator'
import type { TenantAiService } from '../ai-gateway/tenant-service'
import { AiGateway } from '../ai-gateway/gateway'
import { OpenAiAdapter } from '../ai-gateway/providers/openai'
import { GoogleAdapter } from '../ai-gateway/providers/google'
import { AnthropicAdapter } from '../ai-gateway/providers/anthropic'

export class ClinicalAgentModel implements AgentModel {
  private readonly orchestrator: ClinicalAiOrchestrator

  constructor(
    private readonly db: SupabaseClient,
    private readonly accountId: string,
    private readonly personId: string,
    private readonly correlationId: string,
    tenantAi?: TenantAiService,
  ) {
    this.orchestrator = new ClinicalAiOrchestrator(db, tenantAi)
  }

  async generate(
    request: AgentModelRequest,
  ): Promise<AgentModelResponse> {
    const gateway = new AiGateway([
      new OpenAiAdapter(),
      new GoogleAdapter(),
      new AnthropicAdapter(),
    ])

    const result = await this.orchestrator.execute({
      request: {
        accountId: this.accountId,
        personId: this.personId,
        message: request.userMessage,
        correlationId: this.correlationId,
        system: request.systemPrompt,
      },
      context: {
        personId: this.personId,
        authorized: true,
        context: {},
      },
      gateway,
      managedKeys: {
        openai: process.env.OPENAI_API_KEY ?? '',
        google: process.env.GOOGLE_API_KEY ?? '',
        anthropic: process.env.ANTHROPIC_API_KEY ?? '',
      },
    })

    if (result.status !== 'completed' || !result.response) {
      throw new Error(
        result.reason ?? 'Clinical AI execution did not complete',
      )
    }

    return {
      text: result.response,
    }
  }
}
