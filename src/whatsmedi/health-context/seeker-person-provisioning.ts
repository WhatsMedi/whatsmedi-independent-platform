import { createHash, randomBytes } from 'node:crypto'
import type { AccountAuthorization } from '../operations/account-authorization'
import { isAccountAuthorization } from '../operations/account-authorization'
import type { HealthContextPurpose } from './types'
import {
  materializeSeekerPersonContext,
  type ResolvedSeekerPersonSubject,
  type SeekerPersonContext,
} from './seeker-person-context'

const opaqueHandle = /^[A-Za-z0-9_-]{43}$/

export interface SeekerPersonSubjectListingRepository {
  listAuthorizedSubjects(input: {
    accountId: string
    authenticatedUserId: string
    purpose: HealthContextPurpose
  }): Promise<readonly ResolvedSeekerPersonSubject[]>
}

export interface SeekerPersonProvisioningRepository {
  provisionSelf(input: {
    actor: AccountAuthorization
    commandKey: string
    purpose: HealthContextPurpose
    consentVersion: string
  }): Promise<ResolvedSeekerPersonSubject>
  issueSelection(input: {
    actor: AccountAuthorization
    commandKey: string
    subject: ResolvedSeekerPersonSubject
    purpose: HealthContextPurpose
    handleHash: string
    expiresAt: string
  }): Promise<{ expiresAt: string }>
  resolveSelection(input: {
    actor: AccountAuthorization
    purpose: HealthContextPurpose
    handleHash: string
  }): Promise<ResolvedSeekerPersonSubject | null>
}

export interface IssuedSeekerPersonSubjectHandle {
  /** Opaque, server-minted credential. Never substitute a UUID for this. */
  readonly handle: string
  readonly relationship: ResolvedSeekerPersonSubject['relationship']
  readonly expiresAt: string
}

export class SeekerPersonProvisioningError extends Error {
  constructor(message: string, readonly code = '42501') {
    super(message)
    this.name = 'SeekerPersonProvisioningError'
  }
}

function requireActor(value: AccountAuthorization) {
  if (!isAccountAuthorization(value)) {
    throw new SeekerPersonProvisioningError('Application authorization required')
  }
  return value
}

function requireCommandKey(value: string) {
  if (typeof value !== 'string' || value.length < 8 || value.length > 160) {
    throw new SeekerPersonProvisioningError('Malformed seeker person command key', '22023')
  }
  return value
}

function requireConsentVersion(value: string) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > 160) {
    throw new SeekerPersonProvisioningError('Explicit consent version required', '22023')
  }
  return value.trim()
}

function hashHandle(handle: string) {
  if (typeof handle !== 'string' || !opaqueHandle.test(handle)) {
    throw new SeekerPersonProvisioningError('Malformed seeker subject handle')
  }
  return createHash('sha256').update(handle).digest('hex')
}

function expiry(lifetimeMs: number) {
  if (!Number.isSafeInteger(lifetimeMs) || lifetimeMs < 60_000 || lifetimeMs > 8 * 60 * 60 * 1000) {
    throw new SeekerPersonProvisioningError('Seeker subject handle lifetime outside approved bounds', '22023')
  }
  return new Date(Date.now() + lifetimeMs).toISOString()
}

/**
 * Server-side composition boundary for first-use self provisioning and
 * multi-person selection. The public selection result deliberately contains
 * no person/account UUID: only a non-enumerable, short-lived opaque handle.
 */
export class SeekerPersonProvisioningService {
  constructor(
    private readonly subjects: SeekerPersonSubjectListingRepository,
    private readonly repository: SeekerPersonProvisioningRepository,
  ) {}

  async provisionSelf(
    actor: AccountAuthorization,
    purpose: HealthContextPurpose,
    commandKey: string,
    consentVersion: string,
  ): Promise<SeekerPersonContext> {
    const trusted = requireActor(actor)
    const subject = await this.repository.provisionSelf({
      actor: trusted,
      purpose,
      commandKey: requireCommandKey(commandKey),
      consentVersion: requireConsentVersion(consentVersion),
    })
    return materializeSeekerPersonContext(trusted, purpose, subject)
  }

  async list(
    actor: AccountAuthorization,
    purpose: HealthContextPurpose,
    commandKey: string,
    lifetimeMs = 10 * 60 * 1000,
  ): Promise<readonly IssuedSeekerPersonSubjectHandle[]> {
    const trusted = requireActor(actor)
    const key = requireCommandKey(commandKey)
    const candidates = await this.subjects.listAuthorizedSubjects({
      accountId: trusted.accountId,
      authenticatedUserId: trusted.userId,
      purpose,
    })
    const expiresAt = expiry(lifetimeMs)
    const choices: IssuedSeekerPersonSubjectHandle[] = []

    for (const [index, subject] of candidates.entries()) {
      // Revalidate repository output before it is used to mint a credential.
      materializeSeekerPersonContext(trusted, purpose, subject)
      const handle = randomBytes(32).toString('base64url')
      const issued = await this.repository.issueSelection({
        actor: trusted,
        commandKey: `${key}:${index}`,
        subject,
        purpose,
        handleHash: hashHandle(handle),
        expiresAt,
      })
      if (!issued || !Number.isFinite(new Date(issued.expiresAt).getTime()) || new Date(issued.expiresAt).getTime() <= Date.now()) {
        throw new SeekerPersonProvisioningError('Malformed seeker subject selection result', 'P0001')
      }
      choices.push(Object.freeze({
        handle,
        relationship: subject.relationship,
        expiresAt: issued.expiresAt,
      }))
    }
    return Object.freeze(choices)
  }

  async select(
    actor: AccountAuthorization,
    purpose: HealthContextPurpose,
    handle: string,
  ): Promise<SeekerPersonContext> {
    const trusted = requireActor(actor)
    const subject = await this.repository.resolveSelection({
      actor: trusted,
      purpose,
      handleHash: hashHandle(handle),
    })
    if (!subject) throw new SeekerPersonProvisioningError('Active seeker subject selection required')
    return materializeSeekerPersonContext(trusted, purpose, subject)
  }

  static isOpaqueHandle(value: unknown): value is string {
    return typeof value === 'string' && opaqueHandle.test(value)
  }
}
