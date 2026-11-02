import { describe, expect, it, vi } from 'vitest'
import { OpenAiAdapter } from './openai'

describe('OpenAI adapter', () => {
  it('maps a Responses API result and usage with server-side authorization', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ output_text: 'Synthetic health information.', usage: { input_tokens: 10, output_tokens: 6, total_tokens: 16 } }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    const result = await new OpenAiAdapter().generate({ accountId: 'acct', provider: 'openai', mode: 'managed', model: 'gpt-5.6', message: 'Synthetic prompt', correlationId: 'corr' }, 'server-only-test-key')
    expect(result).toMatchObject({ provider: 'openai', text: 'Synthetic health information.', correlationId: 'corr', usage: { promptTokens: 10, completionTokens: 6, totalTokens: 16 } })
    expect(fetchMock).toHaveBeenCalledWith('https://api.openai.com/v1/responses', expect.objectContaining({ headers: expect.objectContaining({ Authorization: 'Bearer server-only-test-key' }) }))
    vi.unstubAllGlobals()
  })

  it('fails closed on provider errors', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 401 })))
    await expect(new OpenAiAdapter().generate({ accountId: 'acct', provider: 'openai', mode: 'managed', model: 'gpt-5.6', message: 'Synthetic prompt', correlationId: 'corr' }, 'test-key')).rejects.toThrow('OpenAI request failed: HTTP 401')
    vi.unstubAllGlobals()
  })
})
