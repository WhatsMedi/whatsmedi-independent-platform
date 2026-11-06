import type { SupabaseClient } from '@supabase/supabase-js'
import type { AccountAuthorization } from '../operations/account-authorization'
import { isAccountAuthorization } from '../operations/account-authorization'
import type { HealthContextPurpose } from './types'
import {
  requireTrustedSeekerPersonContext,
  type ResolvedSeekerPersonSubject,
  type SeekerPersonContext,
} from './seeker-person-context'
import {
  SeekerPersonSessionError,
  type SeekerPersonSessionRepository,
} from './seeker-person-session'

function actor(value: AccountAuthorization) {
  if (!isAccountAuthorization(value)) {
    throw new SeekerPersonSessionError('Application authorization required')
  }
  return value
}

function rpcError(message: string, error: { code?: string } | null) {
  throw new SeekerPersonSessionError(message, error?.code ?? 'P0001')
}

/**
 * Service-role-only adapter.  Session resolution deliberately sends no person
 * identifier: the database derives it from the opaque handle, authenticated
 * actor and current purpose-scoped authority records.
 */
export class SupabaseSeekerPersonSessionRepository
  implements SeekerPersonSessionRepository
{
  constructor(private readonly db: SupabaseClient) {}

  async issue(input: {
    actor: AccountAuthorization
    context: SeekerPersonContext
    commandKey: string
    sessionHash: string
    expiresAt: string
  }): Promise<{ expiresAt: string }> {
    const trusted = actor(input.actor)
    let context: SeekerPersonContext
    try {
      context = requireTrustedSeekerPersonContext(input.context)
    } catch {
      throw new SeekerPersonSessionError('Server-derived seeker session context required')
    }
    if (
      context.actor !== trusted ||
      context.accountId !== trusted.accountId ||
      context.consent.purpose === undefined
    ) {
      throw new SeekerPersonSessionError('Seeker session context mismatch')
    }
    const { data, error } = await this.db.rpc('whatsmedi_seeker_person_session_issue', {
      p_account: trusted.accountId,
      p_actor: trusted.userId,
      p_key: input.commandKey,
      p_person: context.personId,
      p_purpose: context.consent.purpose,
      p_session_hash: input.sessionHash,
      p_expires_at: input.expiresAt,
    })
    if (error) rpcError('Seeker session storage unavailable', error)
    if (
      !data ||
      typeof data !== 'object' ||
      typeof (data as { expiresAt?: unknown }).expiresAt !== 'string'
    ) {
      throw new SeekerPersonSessionError('Malformed seeker session result', 'P0001')
    }
    return { expiresAt: (data as { expiresAt: string }).expiresAt }
  }

  async resolve(input: {
    actor: AccountAuthorization
    purpose: HealthContextPurpose
    sessionHash: string
  }): Promise<ResolvedSeekerPersonSubject | null> {
    const trusted = actor(input.actor)
    const { data, error } = await this.db.rpc('whatsmedi_seeker_person_session_resolve', {
      p_account: trusted.accountId,
      p_actor: trusted.userId,
      p_purpose: input.purpose,
      p_session_hash: input.sessionHash,
    })
    if (error) rpcError('Seeker session resolution unavailable', error)
    return (data ?? null) as ResolvedSeekerPersonSubject | null
  }

  async revoke(input: {
    actor: AccountAuthorization
    sessionHash: string
    reason: string
  }): Promise<void> {
    const trusted = actor(input.actor)
    const { error } = await this.db.rpc('whatsmedi_seeker_person_session_revoke', {
      p_account: trusted.accountId,
      p_actor: trusted.userId,
      p_session_hash: input.sessionHash,
      p_reason: input.reason,
    })
    if (error) rpcError('Seeker session revocation unavailable', error)
  }
}
