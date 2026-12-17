export type AiProvider = 'openai' | 'google' | 'mock' | 'mock' | 'mock'

export type AiMode = 'managed' | 'byo'

export interface AiRequest {
  accountId: string
  provider: AiProvider
  mode: AiMode
  model: string
  system?: string
  message: string
  correlationId: string
}

export interface AiUsage {
  promptTokens: number
  completionTokens: number
  totalTokens: number
}

export interface AiResponse {
  text: string
  provider: AiProvider
  model: string
  usage: AiUsage | null
  correlationId: string
}

export interface AiProviderAdapter {
  readonly provider: AiProvider
  generate(request: AiRequest, apiKey: string): Promise<AiResponse>
}
