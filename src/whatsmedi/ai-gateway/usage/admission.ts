import { createHash } from 'node:crypto'
import { estimateAiCost } from './cost'

export type AiUsageAdmissionState = 'reserved' | 'settled' | 'failed' | 'uncertain' | 'expired'
export type AiUsageAdmissionMode = 'synthetic' | 'live_candidate'

export type AiUsageAdmissionPrincipal = Readonly<{
  tenantId: string
  actorId: string
  personId: string
  purpose: string
}>

export type AiUsageAdmissionRecord = Readonly<{
  id: string
  tenantId: string
  actorId: string
  correlationId: string
  idempotencyKey: string
  fingerprint: string
  capability: string
  model: string
  mode: AiUsageAdmissionMode
  state: AiUsageAdmissionState
  estimatedInputTokens: number
  reservedOutputTokens: number
  reservedUnits: number
  estimatedCost: number
  actualInputTokens: number | null
  actualOutputTokens: number | null
  actualCost: number | null
  pricingVersion: string
  failureCode: string | null
  createdAt: string
  updatedAt: string
}>

export type AiUsageAdmissionInput = Readonly<{
  id: string
  principal: AiUsageAdmissionPrincipal
  correlationId: string
  idempotencyKey: string
  capability: string
  model: string
  mode: AiUsageAdmissionMode
  inputLength: number
  maxOutputTokens: number
  pricingVersion: string
}>

export type AiUsageSettlement = Readonly<{
  inputTokens?: number
  outputTokens?: number
  actualCost?: number
}>

export type AiUsageAdmissionResult =
  | Readonly<{ decision: 'reserved' | 'duplicate' | 'settled' | 'failed'; record: AiUsageAdmissionRecord }>
  | Readonly<{
      decision: 'denied'
      reason:
        | 'invalid_input'
        | 'authorization_denied'
        | 'pricing_unavailable'
        | 'tenant_budget_exceeded'
        | 'idempotency_conflict'
        | 'persistence_unavailable'
        | 'unknown_reservation'
      record: null
    }>

/** The application supplies this only after deriving actor, tenant and purpose server-side. */
export type AiUsageAdmissionPolicy = Readonly<{ maxTenantUnits: number }>

export interface AiUsageAdmissionAuthorization {
  getActivePolicy(principal: AiUsageAdmissionPrincipal): Promise<AiUsageAdmissionPolicy | null>
}

export type AiUsageAdmissionAudit = Readonly<{
  tenantId: string
  actorId: string
  correlationId: string
  idempotencyKey: string
  action: 'ai.usage.reserved' | 'ai.usage.settled' | 'ai.usage.failed'
  state: AiUsageAdmissionState
  capability: string
  model: string
}>

export type AiUsageReservationAttempt =
  | Readonly<{ kind: 'reserved' | 'duplicate'; record: AiUsageAdmissionRecord }>
  | Readonly<{ kind: 'tenant_budget_exceeded' | 'idempotency_conflict' }>

export type AiUsageStateTransition = Readonly<{
  record: AiUsageAdmissionRecord
  changed: boolean
}>

/** Durable storage contract; it stores no prompts, health context, or provider secret. */
export interface AiUsageAdmissionStore {
  reserve(record: AiUsageAdmissionRecord, maxTenantUnits: number): Promise<AiUsageReservationAttempt>
  settle(tenantId: string, actorId: string, idempotencyKey: string, usage: AiUsageSettlement): Promise<AiUsageStateTransition | null>
  fail(tenantId: string, actorId: string, idempotencyKey: string, code: string, uncertain: boolean): Promise<AiUsageStateTransition | null>
  appendAudit(event: AiUsageAdmissionAudit): Promise<void>
}

const identifier = /^[A-Za-z0-9._:-]{1,160}$/
const nonNegativeInteger = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0
const invalid = (): AiUsageAdmissionResult => ({ decision: 'denied', reason: 'invalid_input', record: null })
const denied = (reason: Extract<AiUsageAdmissionResult, { decision: 'denied' }>['reason']): AiUsageAdmissionResult => ({ decision: 'denied', reason, record: null })

function validInput(input: AiUsageAdmissionInput) {
  const { principal } = input
  return [
    input.id,
    principal.tenantId,
    principal.actorId,
    principal.personId,
    principal.purpose,
    input.correlationId,
    input.idempotencyKey,
    input.capability,
    input.model,
    input.pricingVersion,
  ].every((value) => typeof value === 'string' && identifier.test(value)) &&
    nonNegativeInteger(input.inputLength) &&
    nonNegativeInteger(input.maxOutputTokens) && input.maxOutputTokens > 0 &&
    (input.mode === 'synthetic' || input.mode === 'live_candidate')
}

function validSettlement(value: AiUsageSettlement) {
  return [value.inputTokens, value.outputTokens, value.actualCost].every(
    (item) => item === undefined || (typeof item === 'number' && Number.isFinite(item) && item >= 0),
  )
}

function fingerprint(input: AiUsageAdmissionInput) {
  return createHash('sha256')
    .update(JSON.stringify([input.capability, input.model, input.mode, input.inputLength, input.maxOutputTokens, input.pricingVersion]))
    .digest('hex')
}

/**
 * Pre-execution model usage admission. Authorization is server-derived through
 * the supplied port, pricing must be known, and persistence failure denies the
 * attempt before a caller can invoke a model.
 */
export class GovernedAiUsageAdmission {
  constructor(
    private readonly authorization: AiUsageAdmissionAuthorization,
    private readonly store: AiUsageAdmissionStore,
    private readonly now: () => string = () => new Date().toISOString(),
  ) {}

  async reserve(input: AiUsageAdmissionInput): Promise<AiUsageAdmissionResult> {
    if (!validInput(input)) return invalid()
    const policy = await this.policy(input.principal)
    if (!policy) return denied('authorization_denied')

    const estimatedInputTokens = Math.ceil(input.inputLength / 4)
    const estimatedCost = estimateAiCost(input.model, estimatedInputTokens, input.maxOutputTokens)
    if (estimatedCost === null) return denied('pricing_unavailable')

    const timestamp = this.now()
    const record: AiUsageAdmissionRecord = Object.freeze({
      id: input.id,
      tenantId: input.principal.tenantId,
      actorId: input.principal.actorId,
      correlationId: input.correlationId,
      idempotencyKey: input.idempotencyKey,
      fingerprint: fingerprint(input),
      capability: input.capability,
      model: input.model,
      mode: input.mode,
      state: 'reserved',
      estimatedInputTokens,
      reservedOutputTokens: input.maxOutputTokens,
      reservedUnits: estimatedInputTokens + input.maxOutputTokens,
      estimatedCost,
      actualInputTokens: null,
      actualOutputTokens: null,
      actualCost: null,
      pricingVersion: input.pricingVersion,
      failureCode: null,
      createdAt: timestamp,
      updatedAt: timestamp,
    })

    let outcome: AiUsageReservationAttempt
    try {
      outcome = await this.store.reserve(record, policy.maxTenantUnits)
    } catch {
      return denied('persistence_unavailable')
    }
    switch (outcome.kind) {
      case 'tenant_budget_exceeded':
        return denied('tenant_budget_exceeded')
      case 'idempotency_conflict':
        return denied('idempotency_conflict')
      case 'duplicate':
        return { decision: 'duplicate', record: outcome.record }
      case 'reserved':
        if (!(await this.audit(outcome.record, 'ai.usage.reserved'))) {
          await this.failAfterAuditError(outcome.record)
          return denied('persistence_unavailable')
        }
        return { decision: 'reserved', record: outcome.record }
    }
  }

  async settle(
    principal: AiUsageAdmissionPrincipal,
    idempotencyKey: string,
    usage: AiUsageSettlement,
  ): Promise<AiUsageAdmissionResult> {
    if (!this.validPrincipal(principal) || !identifier.test(idempotencyKey) || !validSettlement(usage)) return invalid()
    if (!(await this.policy(principal))) return denied('authorization_denied')
    let transition: AiUsageStateTransition | null
    try {
      transition = await this.store.settle(principal.tenantId, principal.actorId, idempotencyKey, usage)
    } catch {
      return denied('persistence_unavailable')
    }
    if (!transition) return denied('unknown_reservation')
    if (transition.changed && !(await this.audit(transition.record, 'ai.usage.settled'))) return denied('persistence_unavailable')
    return { decision: transition.changed ? 'settled' : 'duplicate', record: transition.record }
  }

  async fail(
    principal: AiUsageAdmissionPrincipal,
    idempotencyKey: string,
    code: string,
    uncertain = false,
  ): Promise<AiUsageAdmissionResult> {
    if (!this.validPrincipal(principal) || !identifier.test(idempotencyKey) || !identifier.test(code)) return invalid()
    if (!(await this.policy(principal))) return denied('authorization_denied')
    let transition: AiUsageStateTransition | null
    try {
      transition = await this.store.fail(principal.tenantId, principal.actorId, idempotencyKey, code, uncertain)
    } catch {
      return denied('persistence_unavailable')
    }
    if (!transition) return denied('unknown_reservation')
    if (transition.changed && !(await this.audit(transition.record, 'ai.usage.failed'))) return denied('persistence_unavailable')
    return { decision: transition.changed ? 'failed' : 'duplicate', record: transition.record }
  }

  private validPrincipal(principal: AiUsageAdmissionPrincipal) {
    return [principal.tenantId, principal.actorId, principal.personId, principal.purpose]
      .every((value) => typeof value === 'string' && identifier.test(value))
  }

  private async policy(principal: AiUsageAdmissionPrincipal) {
    try {
      const policy = await this.authorization.getActivePolicy(principal)
      return policy && nonNegativeInteger(policy.maxTenantUnits) && policy.maxTenantUnits > 0 ? policy : null
    } catch {
      return null
    }
  }

  private async audit(record: AiUsageAdmissionRecord, action: AiUsageAdmissionAudit['action']) {
    try {
      await this.store.appendAudit({
        tenantId: record.tenantId,
        actorId: record.actorId,
        correlationId: record.correlationId,
        idempotencyKey: record.idempotencyKey,
        action,
        state: record.state,
        capability: record.capability,
        model: record.model,
      })
      return true
    } catch {
      return false
    }
  }

  private async failAfterAuditError(record: AiUsageAdmissionRecord) {
    try {
      await this.store.fail(record.tenantId, record.actorId, record.idempotencyKey, 'audit_unavailable', false)
    } catch {
      // The original persistence error is already a fail-closed denial.
    }
  }
}
