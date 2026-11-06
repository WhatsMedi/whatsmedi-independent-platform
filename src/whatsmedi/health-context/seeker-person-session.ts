import { createHash, randomBytes } from 'node:crypto'
import type { AccountAuthorization } from '../operations/account-authorization'
import { isAccountAuthorization } from '../operations/account-authorization'
import type { HealthContextPurpose } from './types'
import {
  materializeSeekerPersonContext,
  requireTrustedSeekerPersonContext,
  type ResolvedSeekerPersonSubject,
  type SeekerPersonContext,
  type SeekerPersonContextRepository,
} from './seeker-person-context'

const opaqueHandle = /^[A-Za-z0-9_-]{43}$/

export interface IssuedSeekerPersonSession {
  /** Opaque credential; it belongs only in a Secure, HttpOnly cookie. */
  readonly handle: string
  readonly expiresAt: string
}

export interface SeekerPersonSessionRepository {
  issue(input: {
    actor: AccountAuthorization
    context: SeekerPersonContext
    commandKey: string
    sessionHash: string
    expiresAt: string
  }): Promise<{ expiresAt: string }>
  resolve(input: {
    actor: AccountAuthorization
    purpose: HealthContextPurpose
    sessionHash: string
  }): Promise<ResolvedSeekerPersonSubject | null>
  revoke(input: {
    actor: AccountAuthorization
    sessionHash: string
    reason: string
  }): Promise<void>
}

export class SeekerPersonSessionError extends Error {
  constructor(message: string, readonly code = '42501') {
    super(message)
    this.name = 'SeekerPersonSessionError'
  }
}

function requireActor(value: AccountAuthorization) {
  if (!isAccountAuthorization(value)) {
    throw new SeekerPersonSessionError('Application authorization required')
  }
  return value
}

function requireCommandKey(value: string) {
  if (typeof value !== 'string' || value.length < 8 || value.length > 200) {
    throw new SeekerPersonSessionError('Malformed seeker session command key', '22023')
  }
  return value
}

function sessionHash(handle: string) {
  if (typeof handle !== 'string' || !opaqueHandle.test(handle)) {
    throw new SeekerPersonSessionError('Malformed seeker session handle')
  }
  return createHash('sha256').update(handle).digest('hex')
}

function expiry(lifetimeMs: number) {
  if (!Number.isSafeInteger(lifetimeMs) || lifetimeMs < 60_000 || lifetimeMs > 8 * 60 * 60 * 1000) {
    throw new SeekerPersonSessionError('Seeker session lifetime outside approved bounds', '22023')
  }
  return new Date(Date.now() + lifetimeMs).toISOString()
}

/**
 * Durable authenticated seeker session boundary. Resolve never takes a
 * client-provided person, family, actor or role. Its repository rechecks the
 * persisted relation on every use, so consent/grant revocation is immediate.
 */
export class SeekerPersonSessionService {
  constructor(
    private readonly subjects: SeekerPersonContextRepository,
    private readonly sessions: SeekerPersonSessionRepository,
  ) {}

  async issue(
    actor: AccountAuthorization,
    purpose: HealthContextPurpose,
    commandKey: string,
    lifetimeMs = 30 * 60 * 1000,
  ): Promise<IssuedSeekerPersonSession> {
    const trusted = requireActor(actor)
    const key = requireCommandKey(commandKey)
    const subject = await this.subjects.resolveActiveSubject({
      accountId: trusted.accountId,
      authenticatedUserId: trusted.userId,
      purpose,
    })
    if (!subject) throw new SeekerPersonSessionError('No active seeker-person binding')
    const context = materializeSeekerPersonContext(trusted, purpose, subject)
    const handle = randomBytes(32).toString('base64url')
    const expiresAt = expiry(lifetimeMs)
    const issued = await this.sessions.issue({
      actor: trusted,
      context,
      commandKey: key,
      sessionHash: sessionHash(handle),
      expiresAt,
    })
    if (!issued || !Number.isFinite(new Date(issued.expiresAt).getTime()) || new Date(issued.expiresAt).getTime() <= Date.now()) {
      throw new SeekerPersonSessionError('Malformed seeker session result', 'P0001')
    }
    return Object.freeze({ handle, expiresAt: issued.expiresAt })
  }

  async resolve(
    actor: AccountAuthorization,
    purpose: HealthContextPurpose,
    handle: string,
  ): Promise<SeekerPersonContext> {
    const trusted = requireActor(actor)
    const subject = await this.sessions.resolve({ actor: trusted, purpose, sessionHash: sessionHash(handle) })
    if (!subject) throw new SeekerPersonSessionError('Active seeker session required')
    return materializeSeekerPersonContext(trusted, purpose, subject)
  }

  async revoke(actor: AccountAuthorization, handle: string, reason: string): Promise<void> {
    const trusted = requireActor(actor)
    if (typeof reason !== 'string' || !reason.trim() || reason.length > 200) {
      throw new SeekerPersonSessionError('Seeker session revocation reason required', '22023')
    }
    await this.sessions.revoke({ actor: trusted, sessionHash: sessionHash(handle), reason: reason.trim() })
  }

  static isOpaqueHandle(value: unknown): value is string {
    return typeof value === 'string' && opaqueHandle.test(value)
  }
}

export function requireServerSeekerContext(value: unknown): SeekerPersonContext {
  return requireTrustedSeekerPersonContext(value)
}
