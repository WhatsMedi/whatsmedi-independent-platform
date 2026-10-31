import type { IdentityRepository } from '../identity/repository'

/**
 * MedCareGPT-facing boundary over the existing WhatsMedi
 * IdentityRepository.
 *
 * The WACRM contact input type is intentionally derived from the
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
    input: Parameters<IdentityRepository['resolveFromWacrmContact']>[0],
  ) {
    return this.identityRepository.resolveFromWacrmContact(input)
  }

  /** @deprecated test/legacy compatibility only; runtime uses resolveWhatsMediContact. */
  async resolveFromWacrmContact(
    input: Parameters<IdentityRepository['resolveFromWacrmContact']>[0],
  ) {
    return this.resolveWhatsMediContact(input)
  }

  async findMappingByWacrmContactId(
    accountId: string,
    wacrmContactId: string,
  ) {
    return this.identityRepository.findMappingByWacrmContactId(
      accountId,
      wacrmContactId,
    )
  }

  async findPersonById(personId: string) {
    return this.identityRepository.findPersonById(personId)
  }
}
