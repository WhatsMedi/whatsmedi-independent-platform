import type { AiProvider, AiProviderAdapter, AiRequest, AiResponse } from './types'

export class AiGateway {
  private readonly providers: Map<AiProvider, AiProviderAdapter>

  constructor(adapters: AiProviderAdapter[]) {
    this.providers = new Map(adapters.map((adapter) => [adapter.provider, adapter]))
  }

  async generate(
    request: AiRequest,
    apiKey: string,
  ): Promise<AiResponse> {
    const adapter = this.providers.get(request.provider)

    if (!adapter) {
      throw new Error(`AI provider not configured: ${request.provider}`)
    }

    if (!apiKey.trim()) {
      throw new Error(`AI API key missing for provider: ${request.provider}`)
    }

    return adapter.generate(request, apiKey)
  }
}
