import { describe, expect, it, vi } from 'vitest'
import { MedCareGPTIdentityAdapter } from './whatsmedi-identity-adapter'

describe('MedCareGPTIdentityAdapter', () => {
  it('delegates WACRM contact identity resolution', async () => {
    const input = {
      accountId: 'account-1',
      wacrmContactId: 'contact-1',
    } as never

    const resolved = {
      person: { id: 'person-1' },
      whatsappIdentity: null,
      mapping: null,
      isNewPerson: false,
    }

    const repository = {
      resolveFromWacrmContact: vi.fn().mockResolvedValue(resolved),
      findMappingByWacrmContactId: vi.fn(),
      findPersonById: vi.fn(),
    }

    const adapter = new MedCareGPTIdentityAdapter(repository as never)

    const result = await adapter.resolveFromWacrmContact(input)

    expect(repository.resolveFromWacrmContact)
      .toHaveBeenCalledWith(input)

    expect(result).toEqual(resolved)
  })

  it('delegates WACRM contact mapping lookup with account and contact IDs', async () => {
    const mapping = {
      personId: 'person-1',
    }

    const repository = {
      resolveFromWacrmContact: vi.fn(),
      findMappingByWacrmContactId: vi.fn().mockResolvedValue(mapping),
      findPersonById: vi.fn(),
    }

    const adapter = new MedCareGPTIdentityAdapter(repository as never)

    const result =
      await adapter.findMappingByWacrmContactId(
        'account-1',
        'contact-1',
      )

    expect(repository.findMappingByWacrmContactId)
      .toHaveBeenCalledWith(
        'account-1',
        'contact-1',
      )

    expect(result).toEqual(mapping)
  })

  it('delegates person lookup', async () => {
    const person = {
      id: 'person-1',
    }

    const repository = {
      resolveFromWacrmContact: vi.fn(),
      findMappingByWacrmContactId: vi.fn(),
      findPersonById: vi.fn().mockResolvedValue(person),
    }

    const adapter = new MedCareGPTIdentityAdapter(repository as never)

    const result = await adapter.findPersonById('person-1')

    expect(repository.findPersonById)
      .toHaveBeenCalledWith('person-1')

    expect(result).toEqual(person)
  })
})
