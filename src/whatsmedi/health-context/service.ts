import type { HealthContextAuthorizationRequest } from './authorization-policy'
import type { HealthContextRepository } from './repository'
import {
  HealthContextAccessPolicy,
  type HealthContextAccessRequest,
} from './access-policy'
import type { HealthContext, HealthContextRequest } from './types'

// HealthContext objects become authority-bearing only after this service has
// checked active membership and purpose-scoped authorization. A plain object
// with the same shape is not accepted by downstream model boundaries.
const trustedContexts = new WeakSet<object>()

export function isTrustedHealthContext(value: unknown): value is HealthContext {
  return typeof value === 'object' && value !== null && trustedContexts.has(value)
}

export class HealthContextAccessError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'HealthContextAccessError'
  }
}

/**
 * Server-side authorization seam. The default policy continues to resolve
 * person authorizations; narrowly scoped server adapters can supply a stricter
 * proof without relaxing the context service or accepting caller identity.
 */
export interface HealthContextAuthorizationChecker {
  isAuthorized(request: HealthContextAuthorizationRequest): Promise<boolean>
}

export class HealthContextService {
  constructor(
    private readonly repository: HealthContextRepository,
    private readonly accessPolicy: HealthContextAccessPolicy,
    private readonly authorizationPolicy: HealthContextAuthorizationChecker,
  ) {}

  async getContext(
    request: HealthContextRequest,
  ): Promise<HealthContext> {
    const membership =
      await this.repository.getPersonAccountMembership(
        request.accountId,
        request.personId,
      )

    if (membership === null) {
      throw new HealthContextAccessError(
        'Person is not a member of the requested account.',
      )
    }

    if (membership !== 'active') {
      throw new HealthContextAccessError(
        'Person account membership is not active.',
      )
    }

    const authorized = await this.authorizationPolicy.isAuthorized({
      accountId: request.accountId,
      personId: request.personId,
      actorType: request.actorType,
      actorId: request.actorId,
      purpose: request.purpose,
    })

    if (!authorized) {
      throw new HealthContextAccessError(
        'Actor is not authorized to access this person health context for the requested purpose.',
      )
    }

    if (!request.actorId) {
      // A custom authorization checker must not be able to turn a missing
      // actor into a role-bearing context.
      throw new HealthContextAccessError(
        'Authenticated actor identity is required for health context.',
      )
    }

    const accessRequest: HealthContextAccessRequest = {
      accountId: request.accountId,
      personId: request.personId,
      purpose: request.purpose,
      actorType: request.actorType,
      actorId: request.actorId,
    }

    const scope = this.accessPolicy.getScope(accessRequest)

    const items = await this.repository.getHealthContextItems(
      request.accountId,
      request.personId,
      request.purpose,
      request.actorType,
      scope.allowedDomains,
    )

    const context: HealthContext = Object.freeze({
      accountId: request.accountId,
      personId: request.personId,
      generatedAt: new Date().toISOString(),
      purpose: request.purpose,
      activeActor: Object.freeze({
        type: request.actorType,
        id: request.actorId,
      }),
      items,
    })
    trustedContexts.add(context)
    return context
  }
}
