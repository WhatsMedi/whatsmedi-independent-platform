import { describe, expect, it, vi } from 'vitest'
import { HealthInformationAgentExecutor } from '../agent-runtime/health-information-executor'
import { ClinicalAgentModel } from './clinical-agent-model'
import { ClinicalAiOrchestrator } from './orchestrator'
import { MockAiAdapter } from '../ai-gateway/providers/mock'
import type { TenantAiService } from '../ai-gateway/tenant-service'

describe('WhatsMedi local health AI vertical E2E', () => {
  it('executes HealthInformationAgentExecutor through Clinical AI and returns local AI text', async () => {
    const accountId = 'local-e2e-account'
    const personId = 'local-e2e-person'
    const correlationId = 'local-health-e2e-001'
    const message = 'What is WhatsMedi?'

    const mockAdapter = new MockAiAdapter()

    const tenantAi = {
      execute: vi.fn(async () =>
        mockAdapter.generate(
          {
            accountId,
            provider: 'mock',
            mode: 'managed',
            model: 'whatsmedi-local',
            message,
            correlationId,
          },
          'local-test-key',
        ),
      ),
    } as unknown as TenantAiService

    const orchestrator = new ClinicalAiOrchestrator(
      {} as never,
      tenantAi,
    )

    const model = new ClinicalAgentModel(
      {} as never,
      accountId,
      personId,
      correlationId,
      tenantAi,
    )

    const executor = new HealthInformationAgentExecutor(model)

    const result = await executor.execute({
      request: {
        accountId,
        personId,
        actorType: 'patient',
        actorId: personId,
        purpose: 'clinical_conversation',
        message,
        agentId: 'health-information',
        requestedCapability: 'health_information.explain',
        correlationId,
      },
      healthContext: {
        purpose: 'clinical_conversation',
        items: [],
      },
      agent: {
        id: 'health-information',
      },
      startedAt: new Date(),
    } as never)

    expect(result.status).toBe('completed')
    expect(result.message).toContain('WhatsMedi local AI test response')
    expect(result.correlationId).toBe(correlationId)
    expect(result.agentId).toBe('health-information')
    expect(tenantAi.execute).toHaveBeenCalledTimes(1)
    expect(mockAdapter.provider).toBe('mock')
  })

  it('keeps the clinical model contract compatible with AgentModel', () => {
    const model = new ClinicalAgentModel(
      {} as never,
      'account',
      'person',
      'correlation',
      {
        execute: vi.fn(),
      } as unknown as TenantAiService,
    )

    expect(typeof model.generate).toBe('function')
  })
})
