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
    return this.identityRepository.resolveFromExternalContact(input)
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
    return this.identityRepository.findMappingByExternalContactId(
      accountId,
      externalContactId,
    )
  }

  /** @deprecated Archived fixture compatibility only. */
  async findMappingByWacrmContactId(accountId: string, contactId: string) {
    return this.findMappingByExternalContactId(accountId, contactId)
  }

  async findPersonById(personId: string) {
    return this.identityRepository.findPersonById(personId)
  }
}
