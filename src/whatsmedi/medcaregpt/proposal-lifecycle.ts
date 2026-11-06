import { createHash, randomUUID } from 'node:crypto'
import {
  hasMinRole,
} from '@/lib/auth/roles'
import {
  isAccountAuthorization,
  type AccountAuthorization,
} from '../operations/account-authorization'

export type GovernedProposalState =
  | 'proposed'
  | 'pending_review'
  | 'approved'
  | 'rejected'
  | 'executed'
  | 'failed'
  | 'revoked'
  | 'expired'

export type GovernedActionProposal = Readonly<{
  id: string
  accountId: string
  personId: string
  proposerId: string
  reviewerId: string | null
  executorId: string | null
  sourceEventId: string
  requestId: string
  actionId: string
  capability: string
  purpose: 'care_coordination'
  correlationId: string
  idempotencyKey: string
  requestDigest: string
  fingerprint: string
  state: GovernedProposalState
  reviewReason: string | null
  executionReference: string | null
  expiresAt: string
  createdAt: string
  submittedAt: string | null
  reviewedAt: string | null
  completedAt: string | null
  updatedAt: string
}>

export type GovernedProposalCreateInput = Readonly<{
  personId: string
  sourceEventId: string
  requestId: string
  actionId: string
  capability: string
  correlationId: string
  idempotencyKey: string
  /** This is reduced to a server-generated digest before persistence. */
  proposedInput: unknown
}>

export type GovernedProposalReview = 'approved' | 'rejected'
export type GovernedProposalOutcome = 'executed' | 'failed'

export interface GovernedActionProposalStore {
  create(
    actor: AccountAuthorization,
    proposal: Omit<GovernedActionProposal, 'reviewerId' | 'executorId' | 'state' | 'reviewReason' | 'executionReference' | 'createdAt' | 'submittedAt' | 'reviewedAt' | 'completedAt' | 'updatedAt'>,
  ): Promise<GovernedActionProposal>
  submit(actor: AccountAuthorization, proposalId: string): Promise<GovernedActionProposal>
  review(
    actor: AccountAuthorization,
    proposalId: string,
    decision: GovernedProposalReview,
    reason: string,
  ): Promise<GovernedActionProposal>
  complete(
    actor: AccountAuthorization,
    proposalId: string,
    outcome: GovernedProposalOutcome,
    executionReference: string,
  ): Promise<GovernedActionProposal>
  revoke(
    actor: AccountAuthorization,
    proposalId: string,
    reason: string,
  ): Promise<GovernedActionProposal>
  read(actor: AccountAuthorization, proposalId: string): Promise<GovernedActionProposal>
}

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const identifier = /^[A-Za-z0-9._:-]{1,160}$/

function canonical(value: unknown): unknown {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return value
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new Error('Proposal input must be JSON serializable')
    return value
  }
  if (Array.isArray(value)) return value.map(canonical)
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>
    return Object.fromEntries(Object.keys(record).sort().map((key) => [key, canonical(record[key])]))
  }
  throw new Error('Proposal input must be JSON serializable')
}

function digest(value: unknown) {
  return createHash('sha256').update(JSON.stringify(canonical(value))).digest('hex')
}

function requireAuthorization(actor: AccountAuthorization) {
  if (!isAccountAuthorization(actor)) throw new Error('Application authorization required')
  return actor
}

function requireIdentifier(value: string, field: string) {
  if (!identifier.test(value)) throw new Error(`Invalid proposal ${field}`)
}

function requireReason(value: string) {
  if (value.trim().length < 3 || value.length > 500) throw new Error('Invalid proposal review reason')
}

/**
 * Metadata-only lifecycle for an AI-suggested action. The service cannot call
 * a healthcare action executor; a terminal outcome is recorded only after a
 * separately authorized transaction boundary reports its own reference.
 */
export class GovernedActionProposalService {
  constructor(
    private readonly store: GovernedActionProposalStore,
    private readonly now: () => string = () => new Date().toISOString(),
    private readonly ttlMs = 15 * 60 * 1000,
  ) {}

  async propose(actor: AccountAuthorization, input: GovernedProposalCreateInput) {
    const authority = requireAuthorization(actor)
    if (!hasMinRole(authority.role, 'admin')) throw new Error('Independent clinical authority required')
    if (!uuid.test(input.personId)) throw new Error('Invalid proposal person')
    for (const [field, value] of Object.entries({
      sourceEventId: input.sourceEventId,
      requestId: input.requestId,
      actionId: input.actionId,
      capability: input.capability,
      correlationId: input.correlationId,
      idempotencyKey: input.idempotencyKey,
    })) requireIdentifier(value, field)
    if (!Number.isSafeInteger(this.ttlMs) || this.ttlMs < 60_000 || this.ttlMs > 24 * 60 * 60 * 1000)
      throw new Error('Invalid proposal lifetime')

    const requestDigest = digest(input.proposedInput)
    const expiresAt = new Date(Date.parse(this.now()) + this.ttlMs).toISOString()
    if (Number.isNaN(Date.parse(expiresAt))) throw new Error('Invalid proposal clock')
    const fingerprint = digest({
      personId: input.personId,
      sourceEventId: input.sourceEventId,
      requestId: input.requestId,
      actionId: input.actionId,
      capability: input.capability,
      correlationId: input.correlationId,
      idempotencyKey: input.idempotencyKey,
      requestDigest,
      purpose: 'care_coordination',
    })
    return this.store.create(authority, {
      id: randomUUID(),
      accountId: authority.accountId,
      personId: input.personId,
      proposerId: authority.userId,
      sourceEventId: input.sourceEventId,
      requestId: input.requestId,
      actionId: input.actionId,
      capability: input.capability,
      purpose: 'care_coordination',
      correlationId: input.correlationId,
      idempotencyKey: input.idempotencyKey,
      requestDigest,
      fingerprint,
      expiresAt,
    })
  }

  async submit(actor: AccountAuthorization, proposalId: string) {
    const authority = requireAuthorization(actor)
    if (!uuid.test(proposalId)) throw new Error('Invalid proposal id')
    return this.store.submit(authority, proposalId)
  }

  async review(actor: AccountAuthorization, proposalId: string, decision: GovernedProposalReview, reason: string) {
    const authority = requireAuthorization(actor)
    if (!hasMinRole(authority.role, 'admin')) throw new Error('Independent reviewer required')
    if (!uuid.test(proposalId) || !['approved', 'rejected'].includes(decision)) throw new Error('Invalid proposal review')
    requireReason(reason)
    return this.store.review(authority, proposalId, decision, reason.trim())
  }

  async recordOutcome(
    actor: AccountAuthorization,
    proposalId: string,
    outcome: GovernedProposalOutcome,
    executionReference: string,
  ) {
    const authority = requireAuthorization(actor)
    if (!hasMinRole(authority.role, 'admin')) throw new Error('Independent clinical authority required')
    if (!uuid.test(proposalId) || !['executed', 'failed'].includes(outcome)) throw new Error('Invalid proposal outcome')
    requireIdentifier(executionReference, 'execution reference')
    return this.store.complete(authority, proposalId, outcome, executionReference)
  }

  async revoke(actor: AccountAuthorization, proposalId: string, reason: string) {
    const authority = requireAuthorization(actor)
    if (!uuid.test(proposalId)) throw new Error('Invalid proposal id')
    requireReason(reason)
    return this.store.revoke(authority, proposalId, reason.trim())
  }

  async read(actor: AccountAuthorization, proposalId: string) {
    const authority = requireAuthorization(actor)
    if (!uuid.test(proposalId)) throw new Error('Invalid proposal id')
    return this.store.read(authority, proposalId)
  }
}
