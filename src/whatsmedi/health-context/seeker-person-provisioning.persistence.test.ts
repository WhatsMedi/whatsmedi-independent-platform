import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createHash, randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { createOperationalDatabase } from '../operations/testing/database'

const caregiverMigration = 'supabase/migrations/20261105010000_caregiver_authority.sql'
const provisioningMigration = 'supabase/migrations/20261105070000_seeker_person_provisioning_and_selection.sql'
const purpose = 'care_coordination'

describe('Seeker person provisioning and opaque selection (local PostgreSQL)', () => {
  let fixture: Awaited<ReturnType<typeof createOperationalDatabase>>
  let account: string
  let foreignAccount: string
  let user: string
  let foreignUser: string
  let caregiver: string
  let dependent: string
  const hash = (seed: string) => createHash('sha256').update(seed).digest('hex')
  const expiry = () => new Date(Date.now() + 10 * 60_000).toISOString()

  async function provision(key: string, consentVersion = 'synthetic-consent-v1') {
    const result = await fixture.sql().query<{ result: Record<string, unknown> }>(
      `select public.whatsmedi_seeker_person_provision_self(
        $1,$2,$3,'care_coordination',$4
      ) result`,
      [account, user, key, consentVersion],
    )
    return result.rows[0].result
  }

  async function issue(actor: string, person: string, key: string, selectionHash: string) {
    const result = await fixture.sql().query<{ result: Record<string, unknown> }>(
      `select public.whatsmedi_seeker_person_selection_issue(
        $1,$2,$3,$4,'care_coordination',$5,$6::timestamptz
      ) result`,
      [account, actor, key, person, selectionHash, expiry()],
    )
    return result.rows[0].result
  }

  async function resolve(actor: string, selectionHash: string, selectedAccount = account) {
    const result = await fixture.sql().query<{ result: Record<string, unknown> | null }>(
      `select public.whatsmedi_seeker_person_selection_resolve(
        $1,$2,'care_coordination',$3
      ) result`,
      [selectedAccount, actor, selectionHash],
    )
    return result.rows[0].result
  }

  beforeAll(async () => {
    fixture = await createOperationalDatabase()
    await fixture.sql().exec(await readFile(caregiverMigration, 'utf8'))
    await fixture.sql().exec(await readFile(provisioningMigration, 'utf8'))
    account = randomUUID()
    foreignAccount = randomUUID()
    user = randomUUID()
    foreignUser = randomUUID()
    caregiver = randomUUID()
    dependent = randomUUID()
    await fixture.sql().query(
      `insert into auth.users(id,phone,phone_confirmed_at) values
       ($1,'910000008101',now()),($2,'910000008102',now()),($3,'910000008103',now())`,
      [user, foreignUser, caregiver],
    )
    await fixture.sql().query('insert into accounts(id) values($1),($2)', [account, foreignAccount])
    await fixture.sql().query(
      `insert into profiles(user_id,account_id,account_role) values
       ($1,$4,'viewer'),($2,$5,'viewer'),($3,$4,'viewer')`,
      [user, foreignUser, caregiver, account, foreignAccount],
    )
    await fixture.sql().query(
      "insert into public.whatsmedi_persons(id,display_name) values($1,'SYNTHETIC dependant')",
      [dependent],
    )
    await fixture.sql().query(
      "insert into public.whatsmedi_person_accounts(account_id,person_id,status) values($1,$2,'active')",
      [account, dependent],
    )
    await fixture.sql().query(
      `insert into public.whatsmedi_person_authorizations(
        account_id,person_id,actor_type,actor_id,purpose,relationship,status
      ) values
       ($1,$2,'patient',$3::text,'care_coordination','dependant','active'),
       ($1,$2,'caregiver',$4::text,'care_coordination','family','active')`,
      [account, dependent, user, caregiver],
    )
    await fixture.sql().query(
      `insert into public.whatsmedi_caregiver_grants(
        account_id,person_id,caregiver_user_id,grantor_user_id,permissions,status,accepted_at
      ) values($1,$2,$3,$4,array['VIEW_HEALTH_RECORDS']::text[],'active',now())`,
      [account, dependent, caregiver, user],
    )
  }, 30_000)

  afterAll(async () => {
    if (fixture) await fixture.close()
  })

  it('provisions exactly one canonical self person under replay and concurrent first use, with consent/version/audit evidence', async () => {
    const [first, second] = await Promise.all([
      provision(`self-concurrent-a-${randomUUID()}`),
      provision(`self-concurrent-b-${randomUUID()}`),
    ])
    expect(first.personId).toBe(second.personId)
    const replayKey = `self-replay-${randomUUID()}`
    const issued = await provision(replayKey)
    const replay = await provision(replayKey)
    expect(replay).toMatchObject({ personId: issued.personId, replayed: true })
    expect(issued).toMatchObject({ relationshipVersion: 1, bindingVersion: 1 })

    const bindings = await fixture.sql().query<{
      person_id: string
      version: number
      consent_version: string
      status: string
    }>(
      `select person_id,version,consent_version,status from public.whatsmedi_seeker_person_bindings
       where account_id=$1 and user_id=$2 and relationship='self'`,
      [account, user],
    )
    expect(bindings.rows).toEqual([
      expect.objectContaining({
        person_id: issued.personId,
        version: 1,
        consent_version: 'synthetic-consent-v1',
        status: 'active',
      }),
    ])
    const durable = await fixture.sql().query<{ memberships: number; grants: number; provisioned: number }>(
      `select
        (select count(*)::int from public.whatsmedi_person_accounts where account_id=$1 and person_id=$2) memberships,
        (select count(*)::int from public.whatsmedi_person_authorizations where account_id=$1 and person_id=$2 and actor_id=$3::text and purpose='care_coordination' and status='active') grants,
        (select count(*)::int from public.whatsmedi_seeker_person_binding_audit where account_id=$1 and user_id=$4 and event='provisioned') provisioned`,
      [account, issued.personId, user, user],
    )
    expect(durable.rows).toEqual([{ memberships: 1, grants: 1, provisioned: 1 }])
    await fixture.reopen()
    expect((await resolve(user, hash('no-selection-yet')))).toBeNull()
  })

  it('issues dependent and caregiver handles, resolves only exact current authority, and leaves foreign tenants untouched', async () => {
    const dependantHash = hash('d')
    await issue(user, dependent, `dependant-${randomUUID()}`, dependantHash)
    expect(await resolve(user, dependantHash)).toMatchObject({
      accountId: account,
      actorUserId: user,
      personId: dependent,
      relationship: 'dependant',
      relationshipVersion: 1,
      provenance: 'authenticated_seeker_binding',
    })

    const caregiverHash = hash('g')
    await issue(caregiver, dependent, `caregiver-${randomUUID()}`, caregiverHash)
    expect(await resolve(caregiver, caregiverHash)).toMatchObject({
      personId: dependent,
      relationship: 'caregiver',
      relationshipVersion: 1,
      permittedScopes: ['VIEW_HEALTH_RECORDS'],
      provenance: 'caregiver_grant',
    })

    expect(await resolve(foreignUser, dependantHash)).toBeNull()
    expect(await resolve(foreignUser, dependantHash, foreignAccount)).toBeNull()
    const foreignEffects = await fixture.sql().query<{ count: number }>(
      `select count(*)::int count from public.whatsmedi_seeker_person_binding_audit
       where account_id=$1`,
      [foreignAccount],
    )
    expect(foreignEffects.rows).toEqual([{ count: 0 }])
  })

  it('denies forged/raw selection material and revokes an existing handle when purpose consent is revoked', async () => {
    const selectionHash = hash('r')
    await issue(user, dependent, `revocation-${randomUUID()}`, selectionHash)
    await expect(
      fixture.sql().query(
        `select public.whatsmedi_seeker_person_selection_resolve(
          $1,$2,'care_coordination',$3
        )`,
        [account, user, dependent],
      ),
    ).rejects.toThrow(/Invalid seeker subject selection lookup/i)
    expect(await resolve(user, hash('forged'))).toBeNull()

    await fixture.sql().query(
      `update public.whatsmedi_person_authorizations set status='revoked'
       where account_id=$1 and person_id=$2 and actor_type='patient' and actor_id=$3::text
         and purpose='care_coordination' and relationship='dependant'`,
      [account, dependent, user],
    )
    expect(await resolve(user, selectionHash)).toBeNull()
    const evidence = await fixture.sql().query<{ status: string; event: string }>(
      `select h.status,a.event from public.whatsmedi_seeker_person_selection_handles h
       join public.whatsmedi_seeker_person_binding_audit a on a.selection_id=h.id
       where h.account_id=$1 and h.handle_hash=$2 order by a.id`,
      [account, selectionHash],
    )
    expect(evidence.rows).toContainEqual({ status: 'revoked', event: 'authorization_lost' })
  })

  it('keeps provisioning/selection RPCs service-role-only and audit immutable', async () => {
    const privileges = await fixture.sql().query<{ anon: boolean; authenticated: boolean; service: boolean }>(
      `select
        has_function_privilege('anon','public.whatsmedi_seeker_person_selection_resolve(uuid,uuid,text,text)','execute') anon,
        has_function_privilege('authenticated','public.whatsmedi_seeker_person_provision_self(uuid,uuid,text,text,text)','execute') authenticated,
        has_function_privilege('service_role','public.whatsmedi_seeker_person_selection_issue(uuid,uuid,text,uuid,text,text,timestamptz)','execute') service`,
    )
    expect(privileges.rows).toEqual([{ anon: false, authenticated: false, service: true }])
    await expect(
      fixture.sql().exec(`update public.whatsmedi_seeker_person_binding_audit set event='selected'`),
    ).rejects.toThrow(/append-only/i)
  })
})
