import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { isAccountAuthorization } from '../operations/account-authorization'
import {
  materializeSeekerPersonContext,
  type ResolvedSeekerPersonSubject,
} from './seeker-person-context'
import {
  SeekerPersonProvisioningError,
  type SeekerPersonProvisioningRepository,
} from './seeker-person-provisioning'

function requireActor(value: unknown) {
  if (!isAccountAuthorization(value)) {
    throw new SeekerPersonProvisioningError('Application authorization required')
  }
  return value
}

function rpcError(message: string, error: { code?: string } | null) {
  throw new SeekerPersonProvisioningError(message, error?.code ?? 'P0001')
}

function subject(value: unknown): ResolvedSeekerPersonSubject {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new SeekerPersonProvisioningError('Malformed seeker person authority result', 'P0001')
  }
  return value as ResolvedSeekerPersonSubject
}

/**
 * Service-role-only persistence adapter. It does not accept a client-selected
 * subject for resolve: only the opaque hash plus the authenticated server
 * account context reaches the database.
 */
export class SupabaseSeekerPersonProvisioningRepository
  implements SeekerPersonProvisioningRepository
{
  constructor(private readonly db: SupabaseClient) {}

  async provisionSelf(input: Parameters<SeekerPersonProvisioningRepository['provisionSelf']>[0]): Promise<ResolvedSeekerPersonSubject> {
    const actor = requireActor(input.actor)
    const { data, error } = await this.db.rpc('whatsmedi_seeker_person_provision_self', {
      p_account: actor.accountId,
      p_actor: actor.userId,
      p_key: input.commandKey,
      p_purpose: input.purpose,
      p_consent_version: input.consentVersion,
    })
    if (error) rpcError('Seeker person provisioning unavailable', error)
    const resolved = subject(data)
    // Fail before a malformed server response becomes an authority object.
    materializeSeekerPersonContext(actor, input.purpose, resolved)
    return resolved
  }

  async issueSelection(input: Parameters<SeekerPersonProvisioningRepository['issueSelection']>[0]): Promise<{ expiresAt: string }> {
    const actor = requireActor(input.actor)
    // The person ID only crosses this server-only adapter after the supplied
    // candidate has been independently materialized against the actor.
    const trusted = materializeSeekerPersonContext(actor, input.purpose, input.subject)
    const { data, error } = await this.db.rpc('whatsmedi_seeker_person_selection_issue', {
      p_account: actor.accountId,
      p_actor: actor.userId,
      p_key: input.commandKey,
      p_person: trusted.personId,
      p_purpose: input.purpose,
      p_handle_hash: input.handleHash,
      p_expires_at: input.expiresAt,
    })
    if (error) rpcError('Seeker person selection storage unavailable', error)
    if (!data || typeof data !== 'object' || typeof (data as { expiresAt?: unknown }).expiresAt !== 'string') {
      throw new SeekerPersonProvisioningError('Malformed seeker person selection result', 'P0001')
    }
    return { expiresAt: (data as { expiresAt: string }).expiresAt }
  }

  async resolveSelection(input: Parameters<SeekerPersonProvisioningRepository['resolveSelection']>[0]): Promise<ResolvedSeekerPersonSubject | null> {
    const actor = requireActor(input.actor)
    const { data, error } = await this.db.rpc('whatsmedi_seeker_person_selection_resolve', {
      p_account: actor.accountId,
      p_actor: actor.userId,
      p_purpose: input.purpose,
      p_handle_hash: input.handleHash,
    })
    if (error) rpcError('Seeker person selection resolution unavailable', error)
    if (data == null) return null
    return subject(data)
  }
}

export function createServiceRoleSeekerPersonProvisioningRepository(): SupabaseSeekerPersonProvisioningRepository {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !serviceRoleKey) {
    throw new SeekerPersonProvisioningError(
      'NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required for seeker person provisioning',
    )
  }
  return new SupabaseSeekerPersonProvisioningRepository(
    createClient(url, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    }),
  )
}
