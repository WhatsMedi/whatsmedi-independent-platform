import type { PersonId } from '../identity/types'
import type {
  HealthContextActorType,
  HealthContextItem,
  HealthContextPurpose,
} from '../health-context/types'
import type { HealthContextDomain } from '../health-context/access-policy'
import type { HealthContextRepository } from '../health-context/repository'

/**
 * MedCareGPT-facing boundary over the existing WhatsMedi
 * HealthContextRepository.
 *
 * MedCareGPT does not create a second health-context system.
 * Authorization and domain filtering remain owned by WhatsMedi.
 */
export class MedCareGPTHealthContextAdapter {
  constructor(
    private readonly healthContextRepository: HealthContextRepository,
  ) {}

  async getPersonAccountMembership(
    accountId: string,
    personId: PersonId,
  ): Promise<'active' | 'inactive' | null> {
    return this.healthContextRepository.getPersonAccountMembership(
      accountId,
      personId,
    )
  }

  async getHealthContextItems(
    accountId: string,
    personId: PersonId,
    purpose: HealthContextPurpose,
    actorType: HealthContextActorType,
    allowedDomains: readonly HealthContextDomain[],
  ): Promise<HealthContextItem[]> {
    return this.healthContextRepository.getHealthContextItems(
      accountId,
      personId,
      purpose,
      actorType,
      allowedDomains,
    )
  }
}
