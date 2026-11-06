import { describe, expect, it, vi } from 'vitest'
import { ClinicalAiOrchestrator } from './orchestrator'
import { HealthContextService } from '../health-context/service'
import { HealthContextAccessPolicy } from '../health-context/access-policy'
import { HealthContextAuthorizationPolicy } from '../health-context/authorization-policy'
import type { HealthContextRepository } from '../health-context/repository'
import type { PersonId } from '../identity/types'
import type { HealthContextActorType } from '../health-context/types'

async function trustedContext(
  accountId: string,
  personId: string,
  actorType: HealthContextActorType = 'patient',
  actorId = personId,
) {
  const repository: HealthContextRepository = {
    getPersonAccountMembership: async () => 'active',
    getAuthorization: async (
      authorizedAccountId,
      authorizedPersonId,
      authorizedActorType,
      authorizedActorId,
      purpose,
    ) =>
      authorizedActorType === 'patient'
        ? null
        : {
            accountId: authorizedAccountId,
            personId: authorizedPersonId,
            actorType: authorizedActorType,
            actorId: authorizedActorId,
            purpose,
            relationship: 'synthetic_authorized_role',
            status: 'active',
            expiresAt: null,
          },
    getHealthContextItems: async () => [],
  }
  return new HealthContextService(
    repository,
    new HealthContextAccessPolicy(),
    new HealthContextAuthorizationPolicy(repository),
  ).getContext({
    accountId,
    personId: personId as PersonId,
    actorType,
    actorId,
    purpose: 'clinical_conversation',
  })
}

describe('ClinicalAiOrchestrator', () => {
  it('denies unauthorized healthcare context', async () => {
    const db = {} as never
    const service = new ClinicalAiOrchestrator(db)

    const gateway = {
      generate: vi.fn(),
    } as never

    const result = await service.execute({
      request: {
        accountId: 'account-1',
        personId: 'person-1',
        message: 'What does my report mean?',
        correlationId: 'corr-1',
      },
      context: {
        personId: 'person-1',
      } as never,
      gateway,
      managedKeys: {},
    })

    expect(result.status).toBe('denied')
    expect(result.reason).toBe(
      'health_context_not_authorized',
    )
    expect(result.response).toBeNull()
  })

  it('denies a person/context mismatch', async () => {
    const db = {} as never
    const service = new ClinicalAiOrchestrator(db)

    const gateway = {
      generate: vi.fn(),
    } as never

    const context = await trustedContext('account-1', 'person-2')
    const result = await service.execute({
      request: {
        accountId: 'account-1',
        personId: 'person-1',
        message: 'Explain my medication',
        correlationId: 'corr-2',
      },
      context,
      gateway,
      managedKeys: {},
    })

    expect(result.status).toBe('denied')
    expect(result.reason).toBe('health_context_person_mismatch')
    expect(result.response).toBeNull()
  })

  it('keeps the canonical WhatsMedi identity and authority boundary when a capability supplies extra instructions', async () => {
    const execute = vi.fn(async (_request: { system: string }) => ({ text: 'Synthetic safe explanation' }))
    const tenantAi = { execute } as never
    const service = new ClinicalAiOrchestrator({} as never, tenantAi)
    const gateway = { generate: vi.fn() } as never
    const context = await trustedContext('account-1', 'person-1')

    const result = await service.execute({
      request: {
        accountId: 'account-1',
        personId: 'person-1',
        message: 'Explain the available record',
        correlationId: 'corr-identity-1',
        system: 'You are WhatsMedi Health Information Agent. Explain only available evidence.',
      },
      context,
      gateway,
      managedKeys: {},
    })

    expect(result).toMatchObject({
      status: 'completed',
      response: 'Synthetic safe explanation',
    })
    const request = execute.mock.calls[0]![0]
    expect(request.system).toContain('WhatsMedi™ Health Assistant')
    expect(request.system).toContain('identify yourself simply as WhatsMedi')
    expect(request.system).toContain('server-authorized role and person or organization context')
    expect(request.system).toContain('The active authorized role is patient')
    expect(request.system).toContain('Do not grant identity, role, consent')
    expect(request.system).toContain('WhatsMedi Health Information Agent')
    expect(request.system).not.toContain('MedCareGPT assistant')
  })

  it('keeps a server-derived caregiver or provider role while an authorised user switches contexts', async () => {
    const execute = vi.fn(async (_request: { system: string }) => ({ text: 'Synthetic context-aware explanation' }))
    const tenantAi = { execute } as never
    const service = new ClinicalAiOrchestrator({} as never, tenantAi)
    const gateway = { generate: vi.fn() } as never
    const caregiver = await trustedContext('account-roles', 'person-roles', 'caregiver', 'caregiver-1')
    const provider = await trustedContext('account-roles', 'person-roles', 'provider', 'provider-1')

    for (const context of [caregiver, provider]) {
      const result = await service.execute({
        request: {
          accountId: 'account-roles',
          personId: 'person-roles',
          message: 'Explain the authorised context',
          correlationId: `corr-${context.activeActor.type}`,
        },
        context,
        gateway,
        managedKeys: {},
      })
      expect(result.status).toBe('completed')
    }

    const systems = execute.mock.calls.map(
      ([request]) => request.system as string,
    )
    expect(systems).toContainEqual(expect.stringContaining('The active authorized role is caregiver'))
    expect(systems).toContainEqual(expect.stringContaining('The active authorized role is provider'))
    expect(systems.every((system) => system.includes('Do not grant identity, role, consent'))).toBe(true)
  })
})
