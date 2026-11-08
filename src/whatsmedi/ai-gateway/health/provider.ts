import type { AiProvider } from '../types'

export interface ProviderHealthResult {
  provider: AiProvider
  healthy: boolean
  latencyMs: number
  error?: string
}

export async function providerHealthCheck(
  provider: AiProvider,
  apiKey: string,
): Promise<ProviderHealthResult> {
  const started = Date.now()

  try {
    if (!apiKey.trim()) {
      throw new Error('API key is required')
    }

    const endpoint = provider === 'openai'
      ? 'https://api.openai.com/v1/models'
      : provider === 'anthropic'
        ? 'https://api.anthropic.com/v1/models'
        : 'https://generativelanguage.googleapis.com/v1beta/models'

    const headers: Record<string, string> = provider === 'openai'
      ? { Authorization: `Bearer ${apiKey}` }
      : provider === 'anthropic'
        ? { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' }
        : { 'x-goog-api-key': apiKey }

    const response = await fetch(endpoint, {
      method: 'GET',
      headers,
    })

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`)
    }

    return {
      provider,
      healthy: true,
      latencyMs: Date.now() - started,
    }
  } catch (error) {
    return {
      provider,
      healthy: false,
      latencyMs: Date.now() - started,
      error:
        error instanceof Error
          ? error.message
          : 'Unknown provider error',
    }
  }
}
