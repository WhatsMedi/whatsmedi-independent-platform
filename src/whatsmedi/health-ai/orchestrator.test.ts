import { describe, expect, it, vi } from 'vitest'
import { ClinicalAiOrchestrator } from './orchestrator'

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
        authorized: false,
        context: {},
      },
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

    const result = await service.execute({
      request: {
        accountId: 'account-1',
        personId: 'person-1',
        message: 'Explain my medication',
        correlationId: 'corr-2',
      },
      context: {
        personId: 'person-2',
        authorized: true,
        context: {},
      },
      gateway,
      managedKeys: {},
    })

    expect(result.status).toBe('denied')
    expect(result.reason).toBe('health_context_person_mismatch')
    expect(result.response).toBeNull()
  })
})
