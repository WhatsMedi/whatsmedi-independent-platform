import type { AiProviderAdapter, AiRequest, AiResponse } from '../types';

export class OpenAiAdapter implements AiProviderAdapter {
  readonly provider = 'openai' as const;

  async generate(request: AiRequest, apiKey: string): Promise<AiResponse> {
    const response = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: request.model,
        instructions: request.system,
        store: false,
        input: request.message,
      }),
    });

    if (!response.ok) {
      throw new Error(`OpenAI request failed: HTTP ${response.status}`);
    }

    const data = (await response.json()) as {
      output_text?: string;
      output?: Array<{ content?: Array<{ type: string; text?: string }> }>;
      usage?: {
        input_tokens?: number;
        output_tokens?: number;
        total_tokens?: number;
      };
    };

    const promptTokens = data.usage?.input_tokens ?? 0;
    const completionTokens = data.usage?.output_tokens ?? 0;

    return {
      text:
        data.output_text ??
        data.output
          ?.flatMap((row) => row.content ?? [])
          .filter((c) => c.type === 'output_text')
          .map((c) => c.text ?? '')
          .join('') ??
        '',
      provider: 'openai',
      model: request.model,
      usage: data.usage
        ? {
            promptTokens,
            completionTokens,
            totalTokens: data.usage.total_tokens ?? promptTokens + completionTokens,
          }
        : null,
      correlationId: request.correlationId,
    };
  }
}
