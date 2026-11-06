import { randomUUID } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { SupabaseSeekerPersonContextRepository } from './supabase-seeker-person-context-repository'

type TableRows = Record<string, Record<string, unknown>[]>

function client(rows: TableRows) {
  const calls: Array<{ table: string; filters: Array<[string, unknown]> }> = []
  return {
    calls,
    from(table: string) {
      const filters: Array<[string, unknown]> = []
      const query = {
        select() {
          return query
        },
        eq(column: string, value: unknown) {
          filters.push([column, value])
          return query
        },
        in(column: string, value: unknown[]) {
          filters.push([column, value])
          return query
        },
        then<TResult1 = { data: unknown[]; error: null }>(
          onfulfilled?: ((value: { data: unknown[]; error: null }) => TResult1 | PromiseLike<TResult1>) | null,
        ) {
          calls.push({ table, filters: [...filters] })
          return Promise.resolve({ data: rows[table] ?? [], error: null }).then(onfulfilled)
        },
      }
      return query
    },
  }
}

describe('SupabaseSeekerPersonContextRepository', () => {
  it('derives exactly one active self binding from authenticated actor and purpose only', async () => {
    const accountId = randomUUID()
    const actorId = randomUUID()
    const personId = randomUUID()
    const db = client({
      whatsmedi_person_authorizations: [
        {
          account_id: accountId,
          person_id: personId,
          actor_type: 'patient',
          relationship: 'self',
          status: 'active',
          expires_at: null,
        },
      ],
      whatsmedi_caregiver_grants: [],
      whatsmedi_person_accounts: [{ person_id: personId, status: 'active' }],
    })
    const result = await new SupabaseSeekerPersonContextRepository(db as never)
      .resolveActiveSubject({
        accountId,
        authenticatedUserId: actorId,
        purpose: 'care_coordination',
      })

    expect(result).toMatchObject({
      accountId,
      actorUserId: actorId,
      personId,
      relationship: 'self',
      provenance: 'authenticated_seeker_binding',
    })
    expect(db.calls).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          table: 'whatsmedi_person_authorizations',
          filters: expect.arrayContaining([
            ['account_id', accountId],
            ['actor_type', 'patient'],
            ['actor_id', actorId],
            ['purpose', 'care_coordination'],
          ]),
        }),
      ]),
    )
    expect(JSON.stringify(db.calls)).not.toContain('requestedPerson')
  })

  it('fails closed for ambiguity, inactive person membership, expiry and an unrelated caregiver scope', async () => {
    const accountId = randomUUID()
    const actorId = randomUUID()
    const p1 = randomUUID()
    const p2 = randomUUID()
    const ambiguous = client({
      whatsmedi_person_authorizations: [
        { account_id: accountId, person_id: p1, actor_type: 'patient', relationship: 'self', status: 'active', expires_at: null },
        { account_id: accountId, person_id: p2, actor_type: 'patient', relationship: 'dependant', status: 'active', expires_at: null },
      ],
      whatsmedi_caregiver_grants: [],
      whatsmedi_person_accounts: [
        { person_id: p1, status: 'active' },
        { person_id: p2, status: 'active' },
      ],
    })
    await expect(new SupabaseSeekerPersonContextRepository(ambiguous as never).resolveActiveSubject({
      accountId, authenticatedUserId: actorId, purpose: 'care_coordination',
    })).resolves.toBeNull()

    const inactive = client({
      whatsmedi_person_authorizations: [
        { account_id: accountId, person_id: p1, actor_type: 'patient', relationship: 'self', status: 'active', expires_at: null },
      ],
      whatsmedi_caregiver_grants: [],
      whatsmedi_person_accounts: [{ person_id: p1, status: 'inactive' }],
    })
    await expect(new SupabaseSeekerPersonContextRepository(inactive as never).resolveActiveSubject({
      accountId, authenticatedUserId: actorId, purpose: 'care_coordination',
    })).resolves.toBeNull()

    const expired = client({
      whatsmedi_person_authorizations: [
        { account_id: accountId, person_id: p1, actor_type: 'patient', relationship: 'self', status: 'active', expires_at: new Date(Date.now() - 1).toISOString() },
      ],
      whatsmedi_caregiver_grants: [{
        account_id: accountId, person_id: p2, permissions: ['VIEW_REPORTS'], status: 'active', expires_at: null,
      }],
      whatsmedi_person_accounts: [],
    })
    await expect(new SupabaseSeekerPersonContextRepository(expired as never).resolveActiveSubject({
      accountId, authenticatedUserId: actorId, purpose: 'care_coordination',
    })).resolves.toBeNull()
  })

  it('derives a caregiver target only through an exact current grant, purpose consent and active membership', async () => {
    const accountId = randomUUID()
    const actorId = randomUUID()
    const personId = randomUUID()
    const db = client({
      whatsmedi_person_authorizations: [{
        account_id: accountId,
        person_id: personId,
        actor_type: 'caregiver',
        relationship: 'family',
        status: 'active',
        expires_at: null,
      }],
      whatsmedi_caregiver_grants: [{
        account_id: accountId,
        person_id: personId,
        permissions: ['VIEW_REPORTS', 'VIEW_HEALTH_RECORDS'],
        status: 'active',
        expires_at: null,
      }],
      whatsmedi_person_accounts: [{ person_id: personId, status: 'active' }],
    })
    await expect(new SupabaseSeekerPersonContextRepository(db as never).resolveActiveSubject({
      accountId, authenticatedUserId: actorId, purpose: 'care_coordination',
    })).resolves.toMatchObject({
      relationship: 'caregiver',
      personId,
      provenance: 'caregiver_grant',
      permittedScopes: ['VIEW_REPORTS', 'VIEW_HEALTH_RECORDS'],
    })
  })

  it('denies a caregiver grant without an exact current purpose authorization', async () => {
    const accountId = randomUUID()
    const actorId = randomUUID()
    const personId = randomUUID()
    const db = client({
      whatsmedi_person_authorizations: [],
      whatsmedi_caregiver_grants: [{
        account_id: accountId,
        person_id: personId,
        permissions: ['VIEW_HEALTH_RECORDS'],
        status: 'active',
        expires_at: null,
      }],
      whatsmedi_person_accounts: [{ person_id: personId, status: 'active' }],
    })

    await expect(
      new SupabaseSeekerPersonContextRepository(db as never).resolveActiveSubject({
        accountId,
        authenticatedUserId: actorId,
        purpose: 'care_coordination',
      }),
    ).resolves.toBeNull()
  })
})
