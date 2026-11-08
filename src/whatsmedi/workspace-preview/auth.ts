import { ForbiddenError } from '@/lib/auth/account'
import { getCurrentAccount, UnauthorizedError } from '@/lib/auth/account'
import { supabaseAdmin } from '@/lib/flows/admin-client'

/**
 * The browser continuation cookie is deliberately not an identity credential.
 * Every request must first resolve the current Supabase actor and an explicit
 * purpose grant. The opaque cookie is then only a short-lived continuation
 * handle bound to this actor/account pair.
 */
export type WorkspaceActor = Readonly<{
  userId: string
  tenantId: string
  consentReference: string
}>

export async function resolveWorkspaceActor(): Promise<WorkspaceActor> {
  let account
  try {
    account = await getCurrentAccount()
  } catch (error) {
    if (error instanceof UnauthorizedError || error instanceof ForbiddenError) throw error
    throw new ForbiddenError('Workspace identity could not be resolved')
  }

  const { data, error } = await supabaseAdmin()
    .from('whatsmedi_person_authorizations')
    .select('person_id, expires_at')
    .eq('account_id', account.accountId)
    .eq('actor_type', 'patient')
    .eq('actor_id', account.userId)
    .eq('purpose', 'clinical_conversation')
    .eq('status', 'active')
    .limit(1)

  if (error) {
    console.error('[workspace-auth] consent lookup failed:', error)
    throw new ForbiddenError('Workspace consent could not be verified')
  }
  const grant = data?.[0]
  if (!grant || (grant.expires_at && Date.parse(grant.expires_at) <= Date.now())) {
    throw new ForbiddenError('Active clinical conversation consent is required')
  }

  return {
    userId: account.userId,
    tenantId: account.accountId,
    consentReference: `${account.accountId}:${grant.person_id}:clinical_conversation`,
  }
}

export function workspaceActorOwnsSession(actor: WorkspaceActor, session: { tenantId: string; subjectId: string } | null | undefined) {
  return Boolean(session && actor.tenantId === session.tenantId && actor.userId === session.subjectId)
}
