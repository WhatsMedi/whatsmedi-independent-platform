import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { PersonId } from '../identity/types'
import type { CaregiverPermission } from '../health-os/caregiver-authority'
import type { HealthContextPurpose } from './types'
import {
  type ResolvedSeekerPersonSubject,
  type SeekerPersonContextRepository,
} from './seeker-person-context'

interface PersonAuthorizationRow {
  account_id: string
  person_id: string
  actor_type: string
  relationship: string
  status: string
  expires_at: string | null
}

interface CaregiverGrantRow {
  account_id: string
  person_id: string
  permissions: string[]
  status: string
  expires_at: string | null
}

interface MembershipRow {
  person_id: string
  status: string
}

export class SupabaseSeekerPersonContextRepositoryError extends Error {
  constructor(message: string, readonly cause?: unknown) {
    super(message)
    this.name = 'SupabaseSeekerPersonContextRepositoryError'
  }
}

const CAREGIVER_SCOPE_FOR_PURPOSE: Partial<
  Record<HealthContextPurpose, CaregiverPermission>
> = {
  clinical_conversation: 'VIEW_HEALTH_RECORDS',
  health_assessment: 'VIEW_HEALTH_RECORDS',
  medication_action: 'MANAGE_REMINDERS',
  appointment_booking: 'MANAGE_APPOINTMENTS',
  diagnostic_action: 'VIEW_REPORTS',
  care_coordination: 'VIEW_HEALTH_RECORDS',
  follow_up: 'VIEW_REQUEST_STATUS',
}

function isCurrent(expiresAt: string | null): boolean {
  return (
    expiresAt === null ||
    (Number.isFinite(new Date(expiresAt).getTime()) &&
      new Date(expiresAt).getTime() > Date.now())
  )
}

function activePersonIds(rows: MembershipRow[]): ReadonlySet<string> {
  return new Set(
    rows
      .filter((row) => row.status === 'active')
      .map((row) => row.person_id),
  )
}

function earliestExpiry(
  left: string | null,
  right: string | null,
): string | null {
  if (left === null) return right
  if (right === null) return left
  return new Date(left).getTime() <= new Date(right).getTime() ? left : right
}

/**
 * Service-role-only resolver for the existing durable authority records.
 * It receives no requested person or family identifier. If the actor has
 * zero or more than one eligible current subject, it returns null so the
 * caller must use a future server-issued opaque subject-selection contract.
 */
export class SupabaseSeekerPersonContextRepository
  implements SeekerPersonContextRepository
{
  constructor(private readonly db: SupabaseClient) {}

  /**
   * Server-only candidate discovery for the opaque subject-selection service.
   * It is deliberately not a client-facing method: callers receive no person
   * IDs from the selection service, only freshly minted opaque handles.
   */
  async listAuthorizedSubjects(input: {
    accountId: string
    authenticatedUserId: string
    purpose: HealthContextPurpose
  }): Promise<readonly ResolvedSeekerPersonSubject[]> {
    const [patientResult, caregiverAuthorizationResult, caregiverGrantResult] =
      await Promise.all([
      this.db
        .from('whatsmedi_person_authorizations')
        .select('account_id,person_id,actor_type,relationship,status,expires_at')
        .eq('account_id', input.accountId)
        .eq('actor_type', 'patient')
        .eq('actor_id', input.authenticatedUserId)
        .eq('purpose', input.purpose)
        .eq('status', 'active'),
      this.db
        .from('whatsmedi_person_authorizations')
        .select('account_id,person_id,actor_type,relationship,status,expires_at')
        .eq('account_id', input.accountId)
        .eq('actor_type', 'caregiver')
        .eq('actor_id', input.authenticatedUserId)
        .eq('purpose', input.purpose)
        .eq('status', 'active'),
      this.db
        .from('whatsmedi_caregiver_grants')
        .select('account_id,person_id,permissions,status,expires_at')
        .eq('account_id', input.accountId)
        .eq('caregiver_user_id', input.authenticatedUserId)
        .eq('status', 'active'),
      ])

    if (patientResult.error) {
      throw new SupabaseSeekerPersonContextRepositoryError(
        'Unable to resolve seeker person authorization',
        patientResult.error,
      )
    }
    if (caregiverAuthorizationResult.error) {
      throw new SupabaseSeekerPersonContextRepositoryError(
        'Unable to resolve caregiver purpose authorization',
        caregiverAuthorizationResult.error,
      )
    }
    if (caregiverGrantResult.error) {
      throw new SupabaseSeekerPersonContextRepositoryError(
        'Unable to resolve caregiver person grant',
        caregiverGrantResult.error,
      )
    }

    const patientRows = (patientResult.data ?? []) as PersonAuthorizationRow[]
    const caregiverAuthorizationRows =
      (caregiverAuthorizationResult.data ?? []) as PersonAuthorizationRow[]
    const caregiverRows = (caregiverGrantResult.data ?? []) as CaregiverGrantRow[]
    const candidates: ResolvedSeekerPersonSubject[] = [
      ...patientRows
        .filter(
          (row) =>
            row.account_id === input.accountId &&
            row.actor_type === 'patient' &&
            row.status === 'active' &&
            isCurrent(row.expires_at) &&
            (row.relationship === 'self' || row.relationship === 'dependant'),
        )
        .map((row) => ({
          accountId: input.accountId,
          actorUserId: input.authenticatedUserId,
          personId: row.person_id as PersonId,
          relationship: row.relationship as 'self' | 'dependant',
          // The legacy direct resolver has no separate relationship binding
          // row. Its only valid epoch is the initial durable authorization
          // relationship; opaque selection uses the stricter binding version
          // contract introduced by seeker-person provisioning.
          relationshipVersion: 1,
          permittedScopes: [],
          consent: {
            purpose: input.purpose,
            status: 'active' as const,
            expiresAt: row.expires_at,
          },
          provenance: 'authenticated_seeker_binding' as const,
        })),
    ]

    const caregiverScope = CAREGIVER_SCOPE_FOR_PURPOSE[input.purpose]
    if (caregiverScope) {
      const caregiverAuthorizationByPerson = new Map(
        caregiverAuthorizationRows
          .filter(
            (row) =>
              row.account_id === input.accountId &&
              row.actor_type === 'caregiver' &&
              row.status === 'active' &&
              isCurrent(row.expires_at),
          )
          .map((row) => [row.person_id, row]),
      )
      candidates.push(
        ...caregiverRows
          .filter(
            (row) =>
              row.account_id === input.accountId &&
              row.status === 'active' &&
              isCurrent(row.expires_at) &&
              Array.isArray(row.permissions) &&
              row.permissions.includes(caregiverScope) &&
              caregiverAuthorizationByPerson.has(row.person_id),
          )
          .map((row) => {
            const authorization = caregiverAuthorizationByPerson.get(row.person_id)!
            return {
            accountId: input.accountId,
            actorUserId: input.authenticatedUserId,
            personId: row.person_id as PersonId,
            relationship: 'caregiver' as const,
            relationshipVersion: 1,
            permittedScopes: row.permissions.filter(
              (scope): scope is CaregiverPermission =>
                [
                  'VIEW_HEALTH_RECORDS',
                  'VIEW_REPORTS',
                  'VIEW_REQUEST_STATUS',
                  'MANAGE_APPOINTMENTS',
                  'MANAGE_REMINDERS',
                ].includes(scope as CaregiverPermission),
            ),
            consent: {
              purpose: input.purpose,
              status: 'active' as const,
              // A caregiver context expires when either the purpose consent or
              // the independently accepted grant expires.
              expiresAt: earliestExpiry(row.expires_at, authorization.expires_at),
            },
            provenance: 'caregiver_grant' as const,
            }
          }),
      )
    }

    if (candidates.length === 0) return []

    const memberships = await this.db
      .from('whatsmedi_person_accounts')
      .select('person_id,status')
      .eq('account_id', input.accountId)
      .in(
        'person_id',
        [...new Set(candidates.map((candidate) => candidate.personId))],
      )
    if (memberships.error) {
      throw new SupabaseSeekerPersonContextRepositoryError(
        'Unable to verify active seeker person membership',
        memberships.error,
      )
    }

    const active = activePersonIds((memberships.data ?? []) as MembershipRow[])
    const current = candidates.filter((candidate) => active.has(candidate.personId))
    return current
  }

  async resolveActiveSubject(input: {
    accountId: string
    authenticatedUserId: string
    purpose: HealthContextPurpose
  }): Promise<ResolvedSeekerPersonSubject | null> {
    const current = await this.listAuthorizedSubjects(input)
    // Ambiguity is an authorization denial for an implicit context. A caller
    // must use the separate opaque server-issued selection contract instead
    // of turning an account/person id in a body or query into a target.
    return current.length === 1 ? current[0] : null
  }
}

/** Creates the resolver with server-only service-role credentials. */
export function createServiceRoleSeekerPersonContextRepository(): SupabaseSeekerPersonContextRepository {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !serviceRoleKey) {
    throw new SupabaseSeekerPersonContextRepositoryError(
      'NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required for seeker person resolution',
    )
  }
  return new SupabaseSeekerPersonContextRepository(
    createClient(url, serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
        detectSessionInUrl: false,
      },
    }),
  )
}
