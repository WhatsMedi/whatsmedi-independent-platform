import { PGlite } from '@electric-sql/pglite'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ActionExecutor, ActionRegistry } from '@/whatsmedi/medcaregpt/action-execution'
import { SqlAiUsageAdmissionRepository, type UsageAdmissionSql } from '../repository/usage-admission-repository'
import {
  GovernedAiUsageAdmission,
  type AiUsageAdmissionInput,
  type AiUsageAdmissionPrincipal,
  type AiUsageAdmissionStore,
} from './admission'

let root: string | undefined
let pg: PGlite | undefined

const principal: AiUsageAdmissionPrincipal = {
  tenantId: 'tenant-a', actorId: 'actor-a', personId: 'person-a', purpose: 'care_coordination',
}

const input = (overrides: Partial<AiUsageAdmissionInput> = {}): AiUsageAdmissionInput => ({
  id: 'usage-1', principal, correlationId: 'correlation-1', idempotencyKey: 'usage-key-1',
  capability: 'health_information', model: 'gpt-5.6', mode: 'synthetic', inputLength: 80,
  maxOutputTokens: 20, pricingVersion: 'catalog-v1', ...overrides,
})

async function database() {
  root = await mkdtemp(join(tmpdir(), 'whatsmedi-ai-usage-'))
  pg = new PGlite(join(root, 'database'))
  await pg.waitReady
  await pg.exec(`
    create table whatsmedi_ai_usage_admissions (
      id text primary key, tenant_id text not null, actor_id text not null,
      correlation_id text not null, idempotency_key text not null, fingerprint text not null,
      capability text not null, model text not null, mode text not null, state text not null,
      estimated_input_tokens integer not null, reserved_output_tokens integer not null,
      reserved_units integer not null, estimated_cost numeric not null,
      actual_input_tokens integer, actual_output_tokens integer, actual_cost numeric,
      pricing_version text not null, failure_code text, created_at text not null, updated_at text not null,
      unique(tenant_id, actor_id, idempotency_key)
    );
    create table whatsmedi_ai_usage_admission_audit (
      id serial primary key, tenant_id text not null, actor_id text not null, correlation_id text not null,
      idempotency_key text not null, action text not null, state text not null, capability text not null, model text not null
    );
  `)
  return new SqlAiUsageAdmissionRepository(pg as unknown as UsageAdmissionSql)
}

function admission(
  store: AiUsageAdmissionStore,
  allowed = (candidate: AiUsageAdmissionPrincipal) => candidate.purpose === 'care_coordination' && candidate.actorId !== 'blocked-actor',
  maxTenantUnits = 100,
) {
  return new GovernedAiUsageAdmission({
    getActivePolicy: async (candidate) => allowed(candidate) ? { maxTenantUnits } : null,
  }, store)
}

afterEach(async () => {
  await pg?.close()
  pg = undefined
  if (root) await rm(root, { recursive: true, force: true })
  root = undefined
})

describe('governed AI usage admission', () => {
  it('persists an authorized reservation, reopens it durably, settles it, and records metadata-only audit evidence', async () => {
    let repository = await database()
    let service = admission(repository)
    const first = await service.reserve(input())

    expect(first).toMatchObject({ decision: 'reserved', record: { tenantId: 'tenant-a', actorId: 'actor-a', state: 'reserved', reservedUnits: 40 } })
    await pg!.close()
    pg = new PGlite(join(root!, 'database'))
    await pg.waitReady
    repository = new SqlAiUsageAdmissionRepository(pg as unknown as UsageAdmissionSql)
    service = admission(repository)

    expect(await service.reserve(input())).toMatchObject({ decision: 'duplicate', record: { id: 'usage-1', state: 'reserved' } })
    expect(await service.settle(principal, 'usage-key-1', { inputTokens: 19, outputTokens: 12, actualCost: 0 })).toMatchObject({ decision: 'settled', record: { state: 'settled', actualInputTokens: 19, actualOutputTokens: 12 } })
    expect(await service.settle(principal, 'usage-key-1', { inputTokens: 19, outputTokens: 12, actualCost: 0 })).toMatchObject({ decision: 'duplicate', record: { state: 'settled' } })

    const audit = await pg.query<{ action: string; actor_id: string }>('select action,actor_id from whatsmedi_ai_usage_admission_audit order by id')
    expect(audit.rows).toEqual([
      { action: 'ai.usage.reserved', actor_id: 'actor-a' },
      { action: 'ai.usage.settled', actor_id: 'actor-a' },
    ])
    expect(JSON.stringify(audit.rows)).not.toContain('person-a')
  }, 30_000)

  it('enforces tenant budget, actor-scoped idempotency, and server-derived consent purpose', async () => {
    const repository = await database()
    const service = admission(repository)
    const first = await service.reserve(input())
    expect(first.decision).toBe('reserved')

    const sameKeyOtherActor = await service.reserve(input({
      id: 'usage-2',
      principal: { ...principal, actorId: 'actor-b' },
    }))
    expect(sameKeyOtherActor.decision).toBe('reserved')

    const budgetDenied = await service.reserve(input({
      id: 'usage-3', idempotencyKey: 'usage-key-3', principal: { ...principal, actorId: 'actor-c' },
    }))
    expect(budgetDenied).toEqual({ decision: 'denied', reason: 'tenant_budget_exceeded', record: null })

    const unauthorized = await service.reserve(input({
      id: 'usage-4', idempotencyKey: 'usage-key-4', principal: { ...principal, purpose: 'wrong_purpose' },
    }))
    expect(unauthorized).toEqual({ decision: 'denied', reason: 'authorization_denied', record: null })

    const actorDenied = await service.reserve(input({
      id: 'usage-actor-denied', idempotencyKey: 'usage-key-actor-denied', principal: { ...principal, actorId: 'blocked-actor' },
    }))
    expect(actorDenied).toEqual({ decision: 'denied', reason: 'authorization_denied', record: null })

    const idempotencyConflict = await service.reserve(input({ id: 'usage-conflict', inputLength: 84 }))
    expect(idempotencyConflict).toEqual({ decision: 'denied', reason: 'idempotency_conflict', record: null })

    const crossTenant = await service.reserve(input({
      id: 'usage-5', principal: { ...principal, tenantId: 'tenant-b', actorId: 'actor-c' },
    }))
    expect(crossTenant.decision).toBe('reserved')
  })

  it('fails closed when pricing or persistence is unavailable and leaves no reservation behind', async () => {
    const repository = await database()
    const service = admission(repository)
    expect(await service.reserve(input({ model: 'unknown-model' }))).toEqual({ decision: 'denied', reason: 'pricing_unavailable', record: null })
    expect((await pg!.query<{ count: number }>('select count(*)::int as count from whatsmedi_ai_usage_admissions')).rows[0]?.count).toBe(0)

    const unavailable: AiUsageAdmissionStore = {
      reserve: vi.fn().mockRejectedValue(new Error('storage unavailable')),
      settle: vi.fn(), fail: vi.fn(), appendAudit: vi.fn(),
    }
    expect(await admission(unavailable).reserve(input())).toEqual({ decision: 'denied', reason: 'persistence_unavailable', record: null })
  })

  it('keeps a proposal-like healthcare action separate from model usage and rejects it without consent', async () => {
    const registry = new ActionRegistry()
    const handler = { execute: vi.fn() }
    registry.register({ definition: { actionId: 'proposal.review', capability: 'care_coordination', risk: 'high', requiresConsent: true, requiresConfirmation: true, humanReviewRequired: false }, handler })

    const result = await new ActionExecutor(registry).execute({
      actionId: 'proposal.review', capability: 'care_coordination', accountId: 'tenant-a', personId: 'person-a',
      correlationId: 'proposal-correlation', idempotencyKey: 'proposal-key', input: { proposal: 'synthetic' },
      consentGranted: false, userConfirmed: false,
    })

    expect(result.status).toBe('rejected')
    expect(handler.execute).not.toHaveBeenCalled()
  })
})
