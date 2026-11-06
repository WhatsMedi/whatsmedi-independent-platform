import type { SupabaseClient } from '@supabase/supabase-js'
import {
  isAccountAuthorization,
  type AccountAuthorization,
} from '../operations/account-authorization'
import type {
  GovernedActionProposal,
  GovernedActionProposalStore,
  GovernedProposalOutcome,
  GovernedProposalReview,
} from './proposal-lifecycle'

export interface ProposalSql {
  query<T extends Record<string, unknown>>(
    statement: string,
    values?: readonly unknown[],
  ): Promise<{ rows: T[] }>
}

type ProposalRow = Record<string, unknown>

const states = new Set([
  'proposed', 'pending_review', 'approved', 'rejected', 'executed', 'failed', 'revoked', 'expired',
])

function string(value: unknown) {
  return typeof value === 'string' ? value : String(value)
}

function nullable(value: unknown) {
  return value == null ? null : string(value)
}

export function mapGovernedProposal(value: unknown): GovernedActionProposal {
  const row = value as ProposalRow
  if (!row || typeof row !== 'object' || !states.has(string(row.state))) throw new Error('Invalid governed proposal persistence response')
  return Object.freeze({
    id: string(row.id),
    accountId: string(row.accountId),
    personId: string(row.personId),
    proposerId: string(row.proposerId),
    reviewerId: nullable(row.reviewerId),
    executorId: nullable(row.executorId),
    sourceEventId: string(row.sourceEventId),
    requestId: string(row.requestId),
    actionId: string(row.actionId),
    capability: string(row.capability),
    purpose: 'care_coordination',
    correlationId: string(row.correlationId),
    idempotencyKey: string(row.idempotencyKey),
    requestDigest: string(row.requestDigest),
    fingerprint: string(row.fingerprint),
    state: string(row.state) as GovernedActionProposal['state'],
    reviewReason: nullable(row.reviewReason),
    executionReference: nullable(row.executionReference),
    expiresAt: string(row.expiresAt),
    createdAt: string(row.createdAt),
    submittedAt: nullable(row.submittedAt),
    reviewedAt: nullable(row.reviewedAt),
    completedAt: nullable(row.completedAt),
    updatedAt: string(row.updatedAt),
  })
}

type NewProposal = Parameters<GovernedActionProposalStore['create']>[1]

/** SQL implementation used by local PGlite verification and the server RPC contract. */
export class SqlGovernedActionProposalRepository implements GovernedActionProposalStore {
  constructor(private readonly sql: ProposalSql) {}

  private authority(actor: AccountAuthorization) {
    if (!isAccountAuthorization(actor)) throw new Error('Application authorization required')
    return actor
  }

  private async call(statement: string, values: readonly unknown[]) {
    const result = await this.sql.query<{ value: unknown }>(
      statement,
      values,
    )
    return mapGovernedProposal(result.rows[0]?.value)
  }

  create(actor: AccountAuthorization, proposal: NewProposal) {
    const authority = this.authority(actor)
    return this.call('select public.whatsmedi_create_action_proposal($1::uuid,$2::uuid,$3::uuid,$4::jsonb,$5::text) as value', [
      authority.accountId,
      authority.userId,
      proposal.personId,
      JSON.stringify(proposal),
      proposal.fingerprint,
    ])
  }

  submit(actor: AccountAuthorization, proposalId: string) {
    const authority = this.authority(actor)
    return this.call('select public.whatsmedi_submit_action_proposal($1::uuid,$2::uuid,$3::uuid) as value', [authority.accountId, authority.userId, proposalId])
  }

  review(actor: AccountAuthorization, proposalId: string, decision: GovernedProposalReview, reason: string) {
    const authority = this.authority(actor)
    return this.call('select public.whatsmedi_review_action_proposal($1::uuid,$2::uuid,$3::uuid,$4::text,$5::text) as value', [authority.accountId, authority.userId, proposalId, decision, reason])
  }

  complete(actor: AccountAuthorization, proposalId: string, outcome: GovernedProposalOutcome, executionReference: string) {
    const authority = this.authority(actor)
    return this.call('select public.whatsmedi_complete_action_proposal($1::uuid,$2::uuid,$3::uuid,$4::text,$5::text) as value', [
      authority.accountId, authority.userId, proposalId, outcome, executionReference,
    ])
  }

  revoke(actor: AccountAuthorization, proposalId: string, reason: string) {
    const authority = this.authority(actor)
    return this.call('select public.whatsmedi_revoke_action_proposal($1::uuid,$2::uuid,$3::uuid,$4::text) as value', [authority.accountId, authority.userId, proposalId, reason])
  }

  read(actor: AccountAuthorization, proposalId: string) {
    const authority = this.authority(actor)
    return this.call('select public.whatsmedi_read_action_proposal($1::uuid,$2::uuid,$3::uuid) as value', [authority.accountId, authority.userId, proposalId])
  }
}

/**
 * Server-only Supabase adapter. It uses only migration-owned RPCs; neither
 * account nor actor is accepted from an HTTP or model payload.
 */
export class SupabaseGovernedActionProposalRepository implements GovernedActionProposalStore {
  constructor(private readonly db: SupabaseClient) {}

  private authority(actor: AccountAuthorization) {
    if (!isAccountAuthorization(actor)) throw new Error('Application authorization required')
    return actor
  }

  private async call(name: string, values: Record<string, unknown>) {
    const { data, error } = await this.db.rpc(name, values)
    if (error) throw new Error(`Governed proposal persistence denied: ${error.code ?? error.message}`)
    return mapGovernedProposal(data)
  }

  create(actor: AccountAuthorization, proposal: NewProposal) {
    const authority = this.authority(actor)
    return this.call('whatsmedi_create_action_proposal', {
      p_account: authority.accountId, p_actor: authority.userId, p_person: proposal.personId,
      p_proposal: proposal, p_fingerprint: proposal.fingerprint,
    })
  }

  submit(actor: AccountAuthorization, proposalId: string) {
    const authority = this.authority(actor)
    return this.call('whatsmedi_submit_action_proposal', {
      p_account: authority.accountId, p_actor: authority.userId, p_proposal: proposalId,
    })
  }

  review(actor: AccountAuthorization, proposalId: string, decision: GovernedProposalReview, reason: string) {
    const authority = this.authority(actor)
    return this.call('whatsmedi_review_action_proposal', {
      p_account: authority.accountId, p_actor: authority.userId, p_proposal: proposalId,
      p_decision: decision, p_reason: reason,
    })
  }

  complete(actor: AccountAuthorization, proposalId: string, outcome: GovernedProposalOutcome, executionReference: string) {
    const authority = this.authority(actor)
    return this.call('whatsmedi_complete_action_proposal', {
      p_account: authority.accountId, p_actor: authority.userId, p_proposal: proposalId,
      p_outcome: outcome, p_execution_reference: executionReference,
    })
  }

  revoke(actor: AccountAuthorization, proposalId: string, reason: string) {
    const authority = this.authority(actor)
    return this.call('whatsmedi_revoke_action_proposal', {
      p_account: authority.accountId, p_actor: authority.userId, p_proposal: proposalId, p_reason: reason,
    })
  }

  read(actor: AccountAuthorization, proposalId: string) {
    const authority = this.authority(actor)
    return this.call('whatsmedi_read_action_proposal', {
      p_account: authority.accountId, p_actor: authority.userId, p_proposal: proposalId,
    })
  }
}
