import { describe, expect, it, vi } from 'vitest'
import { providerHealthCheck } from './provider'

describe('AI provider health check', () => {
  it('reports missing credentials without network access', async () => {
    const result = await providerHealthCheck('openai', '')

    expect(result.healthy).toBe(false)
    expect(result.error).toContain('API key is required')
  })

  it('reports provider HTTP failures', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(null, { status: 401 }),
      ),
    )

    const result = await providerHealthCheck(
      'openai',
      'test-key',
    )

    expect(result.healthy).toBe(false)
    expect(result.error).toContain('HTTP 401')

    vi.unstubAllGlobals()
  })

  it('reports successful provider health', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response('{}', { status: 200 }),
      ),
    )

    const result = await providerHealthCheck(
      'google',
      'test-key',
    )

    expect(result.healthy).toBe(true)
    expect(result.provider).toBe('google')
    expect(result.latencyMs).toBeGreaterThanOrEqual(0)

    vi.unstubAllGlobals()
  })
})
