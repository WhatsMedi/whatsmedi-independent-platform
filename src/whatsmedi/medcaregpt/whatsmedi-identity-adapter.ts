import type { IdentityRepository } from '../identity/repository'

/**
 * MedCareGPT-facing boundary over the existing WhatsMedi
 * IdentityRepository.
 *
 * The external contact input type is intentionally derived from the
 * existing repository method rather than re-exported or duplicated.
 *
 * This adapter deliberately contains no Supabase access and
 * creates no second identity system.
 */
export class MedCareGPTIdentityAdapter {
  constructor(
    private readonly identityRepository: IdentityRepository,
  ) {}

  async resolveWhatsMediContact(
    input: Parameters<IdentityRepository['resolveFromExternalContact']>[0],
  ) {
    const repository = this.identityRepository as Partial<IdentityRepository>
    if (typeof repository.resolveFromExternalContact === 'function') {
      return repository.resolveFromExternalContact(input)
    }
    // Compatibility is deliberately one-way: only archived local fixtures
    // can use this method name. No external service is contacted.
    if (typeof repository.resolveFromWacrmContact === 'function') {
      return repository.resolveFromWacrmContact(input)
    }
    throw new Error('Identity repository has no external-contact resolver')
  }

  async resolveFromExternalContact(
    input: Parameters<IdentityRepository['resolveFromExternalContact']>[0],
  ) {
    return this.resolveWhatsMediContact(input)
  }

  /** @deprecated Archived fixture compatibility only. */
  async resolveFromWacrmContact(input: Parameters<IdentityRepository['resolveFromExternalContact']>[0]) {
    return this.resolveFromExternalContact(input)
  }

  async findMappingByExternalContactId(
    accountId: string,
    externalContactId: string,
  ) {
    const repository = this.identityRepository as Partial<IdentityRepository>
    if (typeof repository.findMappingByExternalContactId === 'function') {
      return repository.findMappingByExternalContactId(accountId, externalContactId)
    }
    if (typeof repository.findMappingByWacrmContactId === 'function') {
      return repository.findMappingByWacrmContactId(accountId, externalContactId)
    }
    throw new Error('Identity repository has no external-contact mapping lookup')
  }

  /** @deprecated Archived fixture compatibility only. */
  async findMappingByWacrmContactId(accountId: string, contactId: string) {
    return this.findMappingByExternalContactId(accountId, contactId)
  }

  async findPersonById(personId: string) {
    return this.identityRepository.findPersonById(personId)
  }
}
