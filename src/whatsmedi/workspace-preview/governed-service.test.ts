import { afterEach, describe, expect, it, vi } from 'vitest'
import { executeGovernedSyntheticFixture } from './governed-service'

describe('private governed evaluator transport', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('accepts an explicitly configured HTTPS evaluator and preserves the signed server contract', async () => {
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('WHATSMEDI_PRIVATE_SYNTHETIC_WORKSPACE', '1')
    vi.stubEnv('WHATSMEDI_PRIVATE_PREVIEW_ENABLED', '1')
    vi.stubEnv('WHATSMEDI_PRIVATE_GOVERNED_ENDPOINT', 'https://evaluator.example/internal/medcaregpt/v1/synthetic-evaluate')
    vi.stubEnv('WHATSMEDI_PRIVATE_GOVERNED_SECRET', 'development-only-secret-1234')
    vi.stubEnv('WHATSMEDI_PRIVATE_GOVERNED_DELEGATION', 'development-delegation-1234')
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      status: 'completed',
      content: 'Synthetic acknowledgement.',
      correlationId: 'correlation:test',
      auditRef: 'audit:test',
      provenanceRef: 'provenance:test',
    }), { status: 200, headers: { 'content-type': 'application/json' } }))
    vi.stubGlobal('fetch', fetchMock)

    await expect(executeGovernedSyntheticFixture('idempotency:test', [
      { role: 'user', content: 'Synthetic message.' },
    ])).resolves.toMatchObject({ content: 'Synthetic acknowledgement.' })

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const request = fetchMock.mock.calls[0][0] as string
    const options = fetchMock.mock.calls[0][1] as RequestInit
    expect(request).toBe('https://evaluator.example/internal/medcaregpt/v1/synthetic-evaluate')
    expect(options.method).toBe('POST')
    expect((options.headers as Record<string, string>)['x-whatsmedi-service']).toBe('whatsmedi-nextjs-private-preview')
    expect((options.headers as Record<string, string>)['x-whatsmedi-signature']).toMatch(/^[a-f0-9]{64}$/)
    expect((options.headers as Record<string, string>)['x-whatsmedi-nonce']).toBeTruthy()
    expect(JSON.parse(String(options.body)).delegation).toBe('development-delegation-1234')
  })

  it('rejects a non-loopback HTTP evaluator instead of downgrading transport security', async () => {
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('WHATSMEDI_PRIVATE_SYNTHETIC_WORKSPACE', '1')
    vi.stubEnv('WHATSMEDI_PRIVATE_PREVIEW_ENABLED', '1')
    vi.stubEnv('WHATSMEDI_PRIVATE_GOVERNED_ENDPOINT', 'http://evaluator.example/internal/medcaregpt/v1/synthetic-evaluate')
    vi.stubEnv('WHATSMEDI_PRIVATE_GOVERNED_SECRET', 'development-only-secret-1234')
    vi.stubEnv('WHATSMEDI_PRIVATE_GOVERNED_DELEGATION', 'development-delegation-1234')

    await expect(executeGovernedSyntheticFixture('idempotency:test', [])).rejects.toThrow('PRIVATE_GOVERNED_SERVICE_UNAVAILABLE')
  })
})
