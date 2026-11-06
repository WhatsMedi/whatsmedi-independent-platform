import type { PersonId } from '../identity/types'
import {
  isAccountAuthorization,
  type AccountAuthorization,
} from '../operations/account-authorization'
import {
  CAREGIVER_PERMISSIONS,
  type CaregiverPermission,
} from '../health-os/caregiver-authority'
import type { HealthContextPurpose } from './types'

const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const trustedContexts = new WeakSet<object>()

export type SeekerPersonRelationship = 'self' | 'dependant' | 'caregiver'
export type SeekerPersonProvenance =
  | 'authenticated_seeker_binding'
  | 'verified_channel_binding'
  | 'caregiver_grant'

/**
 * A server-resolved subject record. It deliberately has no caller-provided
 * person, account, family, or actor field: the repository receives only the
 * authenticated account authorization and returns the active subject it has
 * already bound to that actor.
 */
export interface ResolvedSeekerPersonSubject {
  accountId: string
  actorUserId: string
  personId: PersonId
  relationship: SeekerPersonRelationship
  /** Durable relationship record version, never supplied by a browser. */
  relationshipVersion: number
  permittedScopes: readonly CaregiverPermission[]
  consent: {
    purpose: HealthContextPurpose
    status: 'active' | 'revoked' | 'expired'
    expiresAt: string | null
  }
  provenance: SeekerPersonProvenance
}

export interface SeekerPersonContextRepository {
  resolveActiveSubject(input: {
    accountId: string
    authenticatedUserId: string
    purpose: HealthContextPurpose
  }): Promise<ResolvedSeekerPersonSubject | null>
}

/**
 * The only person-bearing context a protected seeker surface should accept.
 * It is frozen and process-branded after account, relationship, consent, and
 * scope checks. An object shaped like this from a request body is not trusted.
 *
 * `familyBoundary` intentionally identifies the existing durable boundary
 * rather than inventing a family identifier that the canonical schema does
 * not yet own. A future explicit family graph can extend this sealed type.
 */
export interface SeekerPersonContext {
  readonly actor: AccountAuthorization
  readonly accountId: string
  readonly personId: PersonId
  readonly relationship: SeekerPersonRelationship
  readonly relationshipVersion: number
  readonly permittedScopes: readonly CaregiverPermission[]
  readonly consent: Readonly<{
    purpose: HealthContextPurpose
    status: 'active'
    expiresAt: string | null
  }>
  readonly tenantBoundary: Readonly<{ accountId: string }>
  readonly familyBoundary: Readonly<{
    kind: 'account_person'
    accountId: string
    personId: PersonId
  }>
  readonly provenance: SeekerPersonProvenance
}

export class SeekerPersonContextError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'SeekerPersonContextError'
  }
}

export function isTrustedSeekerPersonContext(
  value: unknown,
): value is SeekerPersonContext {
  return typeof value === 'object' && value !== null && trustedContexts.has(value)
}

export function requireTrustedSeekerPersonContext(
  value: unknown,
): SeekerPersonContext {
  if (!isTrustedSeekerPersonContext(value)) {
    throw new SeekerPersonContextError('Server-derived seeker person context required')
  }
  return value
}

export function seekerPersonContextAllows(
  context: SeekerPersonContext,
  scope: CaregiverPermission,
): boolean {
  const trusted = requireTrustedSeekerPersonContext(context)
  return trusted.relationship !== 'caregiver' || trusted.permittedScopes.includes(scope)
}

function requireUuid(value: unknown, label: string): asserts value is string {
  if (typeof value !== 'string' || !uuid.test(value)) {
    throw new SeekerPersonContextError(`Malformed ${label}`)
  }
}

function requireRelationshipVersion(value: unknown) {
  if (!Number.isSafeInteger(value) || (value as number) < 1) {
    throw new SeekerPersonContextError('Valid durable seeker relationship version required')
  }
  return value as number
}

function normalizeScopes(
  relationship: SeekerPersonRelationship,
  scopes: readonly CaregiverPermission[],
): readonly CaregiverPermission[] {
  if (!Array.isArray(scopes)) {
    throw new SeekerPersonContextError('Explicit seeker scopes required')
  }

  if (
    scopes.some(
      (scope) =>
        typeof scope !== 'string' ||
        !CAREGIVER_PERMISSIONS.includes(scope as CaregiverPermission),
    )
  ) {
    throw new SeekerPersonContextError('Unsupported seeker scope')
  }

  const normalized = [...new Set(scopes)].sort() as CaregiverPermission[]
  if (normalized.length !== scopes.length) {
    throw new SeekerPersonContextError('Duplicate seeker scope')
  }
  if (relationship === 'caregiver' && normalized.length === 0) {
    throw new SeekerPersonContextError('Caregiver scope required')
  }
  return Object.freeze(normalized)
}

function assertActiveConsent(
  consent: ResolvedSeekerPersonSubject['consent'],
  purpose: HealthContextPurpose,
) {
  if (consent.purpose !== purpose || consent.status !== 'active') {
    throw new SeekerPersonContextError('Active purpose-specific consent required')
  }
  if (
    consent.expiresAt !== null &&
    (!Number.isFinite(new Date(consent.expiresAt).getTime()) ||
      new Date(consent.expiresAt).getTime() <= Date.now())
  ) {
    throw new SeekerPersonContextError('Seeker consent expired')
  }
}

/**
 * Canonical authenticated seeker -> person authority resolver.
 *
 * No method accepts a requested person ID, family ID, or actor ID. The
 * repository may derive a self, dependant, or caregiver target only from the
 * trusted authenticated actor and its durable server-side relationship state.
 */
export class SeekerPersonContextService {
  constructor(private readonly repository: SeekerPersonContextRepository) {}

  async resolve(
    authorization: AccountAuthorization,
    purpose: HealthContextPurpose,
  ): Promise<SeekerPersonContext> {
    if (!isAccountAuthorization(authorization)) {
      throw new SeekerPersonContextError('Application authorization required')
    }

    const subject = await this.repository.resolveActiveSubject({
      accountId: authorization.accountId,
      authenticatedUserId: authorization.userId,
      purpose,
    })
    if (!subject) {
      throw new SeekerPersonContextError('No active seeker-person binding')
    }

    return materializeSeekerPersonContext(authorization, purpose, subject)
  }
}

/**
 * Server composition point for a durable session resolver after its store has
 * rechecked actor, account, relationship, consent and purpose at read time.
 * The WeakSet brand still prevents a WebView body from manufacturing context.
 */
export function materializeSeekerPersonContext(
  authorization: AccountAuthorization,
  purpose: HealthContextPurpose,
  subject: ResolvedSeekerPersonSubject,
): SeekerPersonContext {
    if (!isAccountAuthorization(authorization)) {
      throw new SeekerPersonContextError('Application authorization required')
    }

    requireUuid(subject.accountId, 'account identifier')
    requireUuid(subject.actorUserId, 'authenticated actor identifier')
    requireUuid(subject.personId, 'person identifier')
    const relationshipVersion = requireRelationshipVersion(subject.relationshipVersion)
    if (
      subject.accountId !== authorization.accountId ||
      subject.actorUserId !== authorization.userId
    ) {
      throw new SeekerPersonContextError('Seeker binding provenance mismatch')
    }
    if (!['self', 'dependant', 'caregiver'].includes(subject.relationship)) {
      throw new SeekerPersonContextError('Unsupported seeker relationship')
    }
    if (
      (subject.relationship === 'caregiver' &&
        subject.provenance !== 'caregiver_grant') ||
      (subject.relationship !== 'caregiver' &&
        subject.provenance === 'caregiver_grant')
    ) {
      throw new SeekerPersonContextError('Seeker relationship provenance mismatch')
    }

    assertActiveConsent(subject.consent, purpose)
    const permittedScopes = normalizeScopes(
      subject.relationship,
      subject.permittedScopes,
    )
    const context: SeekerPersonContext = Object.freeze({
      actor: authorization,
      accountId: subject.accountId,
      personId: subject.personId,
      relationship: subject.relationship,
      relationshipVersion,
      permittedScopes,
      consent: Object.freeze({
        purpose,
        status: 'active' as const,
        expiresAt: subject.consent.expiresAt,
      }),
      tenantBoundary: Object.freeze({ accountId: subject.accountId }),
      familyBoundary: Object.freeze({
        kind: 'account_person' as const,
        accountId: subject.accountId,
        personId: subject.personId,
      }),
      provenance: subject.provenance,
    })
    trustedContexts.add(context)
    return context
}
