import type { HealthContext } from '../health-context/types'

export interface AgentModelRequest {
  systemPrompt: string
  userMessage: string
  /** Present only after AgentRuntime obtained a purpose-authorized context. */
  healthContext?: HealthContext
}

export interface AgentModelResponse {
  text: string
}

export interface AgentModel {
  generate(request: AgentModelRequest): Promise<AgentModelResponse>
}
