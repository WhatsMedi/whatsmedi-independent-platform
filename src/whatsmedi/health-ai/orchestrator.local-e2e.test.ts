import { describe, expect, it, vi } from 'vitest'
import { AiGateway } from '../ai-gateway/gateway'
import { MockAiAdapter } from '../ai-gateway/providers/mock'
import { ClinicalAiOrchestrator } from './orchestrator'

describe('WhatsMedi Health AI local E2E', () => {
  it('runs authorized healthcare request through orchestration and Mock AI', async () => {
    const gateway = new AiGateway([
      new MockAiAdapter(),
    ])

    const ai = await gateway.generate(
      {
        accountId: 'test-account',
        provider: 'mock',
        mode: 'managed',
        model: 'whatsmedi-local',
        message: 'What is WhatsMedi?',
        correlationId: 'health-e2e-001',
      },
      'local-test-key',
    )

    const tenantAi = {
      execute: vi.fn().mockResolvedValue(ai),
    }

    const orchestrator = new ClinicalAiOrchestrator(
      {} as never,
      tenantAi as never,
    )

    const result = await orchestrator.execute({
      request: {
        accountId: 'test-account',
        personId: 'person-001',
        message: 'What is WhatsMedi?',
        correlationId: 'health-e2e-001',
      },
      context: {
        personId: 'person-001',
        authorized: true,
        context: {
          source: 'local-e2e',
          purpose: 'clinical_conversation',
        },
      },
      gateway,
      managedKeys: {
        openai: 'local-test-key',
      },
    })

    expect(result.status).toBe('completed')
    expect(result.response).toContain('WhatsMedi local AI test response')
    expect(result.ai?.provider).toBe('mock')
    expect(result.ai?.correlationId).toBe('health-e2e-001')
    expect(tenantAi.execute).toHaveBeenCalledOnce()
  })

  it('blocks unauthorized requests before AI execution', async () => {
    const execute = vi.fn()

    const orchestrator = new ClinicalAiOrchestrator(
      {} as never,
      { execute } as never,
    )

    const result = await orchestrator.execute({
      request: {
        accountId: 'test-account',
        personId: 'person-001',
        message: 'test',
        correlationId: 'health-e2e-002',
      },
      context: {
        personId: 'person-001',
        authorized: false,
        context: {},
      },
      gateway: {} as never,
      managedKeys: {},
    })

    expect(result.status).toBe('denied')
    expect(execute).not.toHaveBeenCalled()
  })
})
