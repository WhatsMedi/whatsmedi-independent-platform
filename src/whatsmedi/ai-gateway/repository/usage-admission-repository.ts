import type {
  AiUsageAdmissionAudit,
  AiUsageAdmissionRecord,
  AiUsageAdmissionStore,
  AiUsageReservationAttempt,
  AiUsageStateTransition,
  AiUsageSettlement,
} from '../usage/admission'

export interface UsageAdmissionSql {
  query<T extends Record<string, unknown>>(statement: string, values?: readonly unknown[]): Promise<{ rows: T[] }>
}

type UsageRow = Record<string, unknown>

const states = new Set(['reserved', 'settled', 'failed', 'uncertain', 'expired'])

function number(value: unknown) {
  return typeof value === 'number' ? value : Number(value)
}

function record(row: UsageRow | undefined): AiUsageAdmissionRecord | null {
  if (!row || !states.has(String(row.state))) return null
  return Object.freeze({
    id: String(row.id),
    tenantId: String(row.tenant_id),
    actorId: String(row.actor_id),
    correlationId: String(row.correlation_id),
    idempotencyKey: String(row.idempotency_key),
    fingerprint: String(row.fingerprint),
    capability: String(row.capability),
    model: String(row.model),
    mode: String(row.mode) as AiUsageAdmissionRecord['mode'],
    state: String(row.state) as AiUsageAdmissionRecord['state'],
    estimatedInputTokens: number(row.estimated_input_tokens),
    reservedOutputTokens: number(row.reserved_output_tokens),
    reservedUnits: number(row.reserved_units),
    estimatedCost: number(row.estimated_cost),
    actualInputTokens: row.actual_input_tokens == null ? null : number(row.actual_input_tokens),
    actualOutputTokens: row.actual_output_tokens == null ? null : number(row.actual_output_tokens),
    actualCost: row.actual_cost == null ? null : number(row.actual_cost),
    pricingVersion: String(row.pricing_version),
    failureCode: row.failure_code == null ? null : String(row.failure_code),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  })
}

/**
 * SQL adapter for the existing AI Gateway usage domain. It performs no DDL;
 * a production installation requires a separately approved schema release.
 */
export class SqlAiUsageAdmissionRepository implements AiUsageAdmissionStore {
  constructor(private readonly sql: UsageAdmissionSql) {}

  async reserve(input: AiUsageAdmissionRecord, maxTenantUnits: number): Promise<AiUsageReservationAttempt> {
    await this.sql.query('begin')
    try {
      const existing = await this.read(input.tenantId, input.actorId, input.idempotencyKey)
      if (existing) {
        await this.sql.query('commit')
        return existing.fingerprint === input.fingerprint
          ? { kind: 'duplicate', record: existing }
          : { kind: 'idempotency_conflict' }
      }
      const total = await this.sql.query<{ total: unknown }>(
        "select coalesce(sum(reserved_units), 0) as total from whatsmedi_ai_usage_admissions where tenant_id=$1 and state in ('reserved','settled','uncertain')",
        [input.tenantId],
      )
      if (number(total.rows[0]?.total) + input.reservedUnits > maxTenantUnits) {
        await this.sql.query('commit')
        return { kind: 'tenant_budget_exceeded' }
      }
      const inserted = await this.sql.query<UsageRow>(
        'insert into whatsmedi_ai_usage_admissions(id,tenant_id,actor_id,correlation_id,idempotency_key,fingerprint,capability,model,mode,state,estimated_input_tokens,reserved_output_tokens,reserved_units,estimated_cost,actual_input_tokens,actual_output_tokens,actual_cost,pricing_version,failure_code,created_at,updated_at) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,null,null,null,$15,null,$16,$17) returning *',
        [input.id, input.tenantId, input.actorId, input.correlationId, input.idempotencyKey, input.fingerprint, input.capability, input.model, input.mode, input.state, input.estimatedInputTokens, input.reservedOutputTokens, input.reservedUnits, input.estimatedCost, input.pricingVersion, input.createdAt, input.updatedAt],
      )
      await this.sql.query('commit')
      const persisted = record(inserted.rows[0])
      if (!persisted) throw new Error('Usage reservation persistence failed')
      return { kind: 'reserved', record: persisted }
    } catch (error) {
      try { await this.sql.query('rollback') } catch { /* transaction is already closed */ }
      throw error
    }
  }

  async settle(tenantId: string, actorId: string, idempotencyKey: string, usage: AiUsageSettlement) {
    const current = await this.read(tenantId, actorId, idempotencyKey)
    if (!current) return null
    if (current.state !== 'reserved') return { record: current, changed: false } satisfies AiUsageStateTransition
    const updated = await this.sql.query<UsageRow>(
      "update whatsmedi_ai_usage_admissions set state='settled',actual_input_tokens=$1,actual_output_tokens=$2,actual_cost=$3,updated_at=$4 where tenant_id=$5 and actor_id=$6 and idempotency_key=$7 and state='reserved' returning *",
      [usage.inputTokens ?? null, usage.outputTokens ?? null, usage.actualCost ?? null, new Date().toISOString(), tenantId, actorId, idempotencyKey],
    )
    const persisted = record(updated.rows[0])
    if (persisted) return { record: persisted, changed: true } satisfies AiUsageStateTransition
    const afterConcurrentWrite = await this.read(tenantId, actorId, idempotencyKey)
    return afterConcurrentWrite ? { record: afterConcurrentWrite, changed: false } satisfies AiUsageStateTransition : null
  }

  async fail(tenantId: string, actorId: string, idempotencyKey: string, code: string, uncertain: boolean) {
    const current = await this.read(tenantId, actorId, idempotencyKey)
    if (!current) return null
    if (current.state !== 'reserved') return { record: current, changed: false } satisfies AiUsageStateTransition
    const updated = await this.sql.query<UsageRow>(
      "update whatsmedi_ai_usage_admissions set state=$1,failure_code=$2,updated_at=$3 where tenant_id=$4 and actor_id=$5 and idempotency_key=$6 and state='reserved' returning *",
      [uncertain ? 'uncertain' : 'failed', code, new Date().toISOString(), tenantId, actorId, idempotencyKey],
    )
    const persisted = record(updated.rows[0])
    if (persisted) return { record: persisted, changed: true } satisfies AiUsageStateTransition
    const afterConcurrentWrite = await this.read(tenantId, actorId, idempotencyKey)
    return afterConcurrentWrite ? { record: afterConcurrentWrite, changed: false } satisfies AiUsageStateTransition : null
  }

  async appendAudit(event: AiUsageAdmissionAudit) {
    await this.sql.query(
      'insert into whatsmedi_ai_usage_admission_audit(tenant_id,actor_id,correlation_id,idempotency_key,action,state,capability,model) values($1,$2,$3,$4,$5,$6,$7,$8)',
      [event.tenantId, event.actorId, event.correlationId, event.idempotencyKey, event.action, event.state, event.capability, event.model],
    )
  }

  private async read(tenantId: string, actorId: string, idempotencyKey: string) {
    const result = await this.sql.query<UsageRow>(
      'select * from whatsmedi_ai_usage_admissions where tenant_id=$1 and actor_id=$2 and idempotency_key=$3',
      [tenantId, actorId, idempotencyKey],
    )
    return record(result.rows[0])
  }
}
