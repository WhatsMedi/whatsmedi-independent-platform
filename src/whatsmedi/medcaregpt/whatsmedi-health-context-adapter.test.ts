import { describe, expect, it, vi } from 'vitest'
import { MedCareGPTHealthContextAdapter } from './whatsmedi-health-context-adapter'

describe('MedCareGPTHealthContextAdapter', () => {
  it('delegates account membership lookup', async () => {
    const repository = {
      getPersonAccountMembership: vi
        .fn()
        .mockResolvedValue('active'),
      getHealthContextItems: vi.fn(),
    }

    const adapter = new MedCareGPTHealthContextAdapter(
      repository as never,
    )

    const result = await adapter.getPersonAccountMembership(
      'account-1',
      'person-1' as never,
    )

    expect(repository.getPersonAccountMembership)
      .toHaveBeenCalledWith(
        'account-1',
        'person-1',
      )

    expect(result).toBe('active')
  })

  it('delegates authorized health-context item retrieval', async () => {
    const items = [
      {
        id: 'health-item-1',
      },
    ]

    const repository = {
      getPersonAccountMembership: vi.fn(),
      getHealthContextItems: vi
        .fn()
        .mockResolvedValue(items),
    }

    const adapter = new MedCareGPTHealthContextAdapter(
      repository as never,
    )

    const result = await adapter.getHealthContextItems(
      'account-1',
      'person-1' as never,
      'clinical_conversation' as never,
      'patient' as never,
      ['diagnoses'] as never,
    )

    expect(repository.getHealthContextItems)
      .toHaveBeenCalledWith(
        'account-1',
        'person-1',
        'clinical_conversation',
        'patient',
        ['diagnoses'],
      )

    expect(result).toEqual(items)
  })
})
