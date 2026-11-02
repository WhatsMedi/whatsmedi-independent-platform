import type { AiProviderAdapter, AiRequest, AiResponse } from '../types'

type AnthropicResponse = {
  content?: Array<{ type?: string; text?: string }>
  usage?: { input_tokens?: number; output_tokens?: number }
}

/** Server-side Anthropic Messages adapter. It never receives browser credentials. */
export class AnthropicAdapter implements AiProviderAdapter {
  readonly provider = 'anthropic' as const

  async generate(request: AiRequest, apiKey: string): Promise<AiResponse> {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: request.model,
        max_tokens: 1024,
        system: request.system,
        messages: [{ role: 'user', content: request.message }],
      }),
    })

    if (!response.ok) {
      throw new Error(`Anthropic request failed: HTTP ${response.status}`)
    }

    const data = (await response.json()) as AnthropicResponse
    const promptTokens = data.usage?.input_tokens ?? 0
    const completionTokens = data.usage?.output_tokens ?? 0

    return {
      text: data.content?.filter((part) => part.type === 'text').map((part) => part.text ?? '').join('') ?? '',
      provider: 'anthropic',
      model: request.model,
      usage: data.usage
        ? { promptTokens, completionTokens, totalTokens: promptTokens + completionTokens }
        : null,
      correlationId: request.correlationId,
    }
  }
}
