import { describe, expect, it, vi } from 'vitest'
import { AiGateway } from '../ai-gateway/gateway'
import { MockAiAdapter } from '../ai-gateway/providers/mock'
import { ClinicalAiOrchestrator } from './orchestrator'
import { HealthContextService } from '../health-context/service'
import { HealthContextAccessPolicy } from '../health-context/access-policy'
import { HealthContextAuthorizationPolicy } from '../health-context/authorization-policy'
import type { HealthContextRepository } from '../health-context/repository'
import type { PersonId } from '../identity/types'

async function trustedContext(accountId: string, personId: string) {
  const repository: HealthContextRepository = {
    getPersonAccountMembership: async () => 'active',
    getAuthorization: async () => null,
    getHealthContextItems: async () => [],
  }
  return new HealthContextService(
    repository,
    new HealthContextAccessPolicy(),
    new HealthContextAuthorizationPolicy(repository),
  ).getContext({
    accountId,
    personId: personId as PersonId,
    actorType: 'patient',
    actorId: personId,
    purpose: 'clinical_conversation',
  })
}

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

    const context = await trustedContext('test-account', 'person-001')
    const result = await orchestrator.execute({
      request: {
        accountId: 'test-account',
        personId: 'person-001',
        message: 'What is WhatsMedi?',
        correlationId: 'health-e2e-001',
      },
      context,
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
      context: { personId: 'person-001' } as never,
      gateway: {} as never,
      managedKeys: {},
    })

    expect(result.status).toBe('denied')
    expect(execute).not.toHaveBeenCalled()
  })
})
