import { describe, expect, it, vi } from 'vitest'
import { AnthropicAdapter } from './anthropic'

describe('Anthropic adapter', () => {
  it('maps a governed Messages response and usage without exposing credentials', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      content: [{ type: 'text', text: 'Synthetic health information.' }],
      usage: { input_tokens: 12, output_tokens: 7 },
    }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    const result = await new AnthropicAdapter().generate({ accountId: 'acct', provider: 'anthropic', mode: 'managed', model: 'claude-3-5-sonnet-latest', message: 'Synthetic prompt', correlationId: 'corr' }, 'server-only-test-key')
    expect(result).toMatchObject({ provider: 'anthropic', text: 'Synthetic health information.', correlationId: 'corr', usage: { promptTokens: 12, completionTokens: 7, totalTokens: 19 } })
    expect(fetchMock).toHaveBeenCalledWith('https://api.anthropic.com/v1/messages', expect.objectContaining({ headers: expect.objectContaining({ 'x-api-key': 'server-only-test-key', 'anthropic-version': '2023-06-01' }) }))
    vi.unstubAllGlobals()
  })

  it('fails closed on provider errors', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 401 })))
    await expect(new AnthropicAdapter().generate({ accountId: 'acct', provider: 'anthropic', mode: 'managed', model: 'claude-3-5-sonnet-latest', message: 'Synthetic prompt', correlationId: 'corr' }, 'test-key')).rejects.toThrow('Anthropic request failed: HTTP 401')
    vi.unstubAllGlobals()
  })
})
