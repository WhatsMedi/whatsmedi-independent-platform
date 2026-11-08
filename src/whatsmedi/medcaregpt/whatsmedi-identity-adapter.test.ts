import { describe, expect, it, vi } from 'vitest'
import { MedCareGPTIdentityAdapter } from './whatsmedi-identity-adapter'

describe('MedCareGPTIdentityAdapter', () => {
  it('delegates independent external-contact identity resolution', async () => {
    const input = {
      accountId: 'account-1',
      externalContactId: 'contact-1',
      phone: '+10000000000',
    } as never

    const resolved = {
      person: { id: 'person-1' },
      whatsappIdentity: null,
      mapping: null,
      isNewPerson: false,
    }

    const repository = {
      resolveFromExternalContact: vi.fn().mockResolvedValue(resolved),
      findMappingByExternalContactId: vi.fn(),
      findPersonById: vi.fn(),
    }

    const adapter = new MedCareGPTIdentityAdapter(repository as never)

    const result = await adapter.resolveFromExternalContact(input)

    expect(repository.resolveFromExternalContact)
      .toHaveBeenCalledWith(input)

    expect(result).toEqual(resolved)
  })

  it('delegates external contact mapping lookup with account and contact IDs', async () => {
    const mapping = {
      personId: 'person-1',
    }

    const repository = {
      resolveFromExternalContact: vi.fn(),
      findMappingByExternalContactId: vi.fn().mockResolvedValue(mapping),
      findPersonById: vi.fn(),
    }

    const adapter = new MedCareGPTIdentityAdapter(repository as never)

    const result =
      await adapter.findMappingByExternalContactId(
        'account-1',
        'contact-1',
      )

    expect(repository.findMappingByExternalContactId)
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
      resolveFromExternalContact: vi.fn(),
      findMappingByExternalContactId: vi.fn(),
      findPersonById: vi.fn().mockResolvedValue(person),
    }

    const adapter = new MedCareGPTIdentityAdapter(repository as never)

    const result = await adapter.findPersonById('person-1')

    expect(repository.findPersonById)
      .toHaveBeenCalledWith('person-1')

    expect(result).toEqual(person)
  })
})
