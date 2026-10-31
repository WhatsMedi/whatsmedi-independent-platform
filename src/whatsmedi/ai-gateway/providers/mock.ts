import type { AiProviderAdapter, AiRequest, AiResponse } from '../types'

export class MockAiAdapter implements AiProviderAdapter {
  readonly provider = 'mock' as const

  async generate(
    request: AiRequest,
    _apiKey: string,
  ): Promise<AiResponse> {
    void _apiKey
    const message = request.message.trim()
    const promptTokens = Math.ceil(message.length / 4)
    const completionTokens = 12

    return {
      text: `WhatsMedi local AI test response. Received: "${message}"`,
      provider: 'mock',
      model: request.model,
      usage: {
        promptTokens,
        completionTokens,
        totalTokens: promptTokens + completionTokens,
      },
      correlationId: request.correlationId,
    }
  }
}
