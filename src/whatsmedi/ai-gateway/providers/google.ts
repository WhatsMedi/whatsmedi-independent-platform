import type {
  AiProviderAdapter,
  AiRequest,
  AiResponse,
} from '../types'

export class GoogleAdapter implements AiProviderAdapter {
  readonly provider = 'google' as const

  async generate(
    request: AiRequest,
    apiKey: string,
  ): Promise<AiResponse> {
    const endpoint =
      `https://generativelanguage.googleapis.com/v1beta/models/` +
      `${encodeURIComponent(request.model)}:generateContent?key=${encodeURIComponent(apiKey)}`

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        systemInstruction: request.system
          ? { parts: [{ text: request.system }] }
          : undefined,
        contents: [
          {
            role: 'user',
            parts: [{ text: request.message }],
          },
        ],
      }),
    })

    if (!response.ok) {
      throw new Error(`Google request failed: HTTP ${response.status}`)
    }

    const data = (await response.json()) as {
      candidates?: Array<{
        content?: {
          parts?: Array<{ text?: string }>
        }
      }>
      usageMetadata?: {
        promptTokenCount?: number
        candidatesTokenCount?: number
        totalTokenCount?: number
      }
    }

    const text =
      data.candidates?.[0]?.content?.parts
        ?.map((part) => part.text ?? '')
        .join('') ?? ''

    const promptTokens = data.usageMetadata?.promptTokenCount ?? 0
    const completionTokens =
      data.usageMetadata?.candidatesTokenCount ?? 0

    return {
      text,
      provider: 'google',
      model: request.model,
      usage: data.usageMetadata
        ? {
            promptTokens,
            completionTokens,
            totalTokens:
              data.usageMetadata.totalTokenCount ??
              promptTokens + completionTokens,
          }
        : null,
      correlationId: request.correlationId,
    }
  }
}
