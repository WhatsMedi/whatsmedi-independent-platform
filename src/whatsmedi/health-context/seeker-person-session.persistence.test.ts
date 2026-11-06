import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { createOperationalDatabase } from '../operations/testing/database'

const sessionMigration = 'supabase/migrations/20261105060000_seeker_person_session_binding.sql'

describe('Seeker person session binding (local PostgreSQL)', () => {
  let fixture: Awaited<ReturnType<typeof createOperationalDatabase>>
  let account: string
  let user: string
  let foreignUser: string
  let firstPerson: string
  let secondPerson: string
  const hash = (seed: string) => seed.padEnd(64, 'a').slice(0, 64)
  const validExpiry = () => new Date(Date.now() + 10 * 60_000).toISOString()

  async function issue(person: string, key: string, sessionHash: string, expiresAt = validExpiry()) {
    const result = await fixture.sql().query<{ result: Record<string, unknown> }>(
      `select public.whatsmedi_seeker_person_session_issue(
        $1,$2,$3,$4,'care_coordination',$5,$6::timestamptz
      ) result`,
      [account, user, key, person, sessionHash, expiresAt],
    )
    return result.rows[0].result
  }

  async function resolve(actor: string, sessionHash: string) {
    const result = await fixture.sql().query<{ result: Record<string, unknown> | null }>(
      `select public.whatsmedi_seeker_person_session_resolve(
        $1,$2,'care_coordination',$3
      ) result`,
      [account, actor, sessionHash],
    )
    return result.rows[0].result
  }

  beforeAll(async () => {
    fixture = await createOperationalDatabase()
    await fixture.sql().exec(await readFile('supabase/migrations/20261105010000_caregiver_authority.sql', 'utf8'))
    await fixture.sql().exec(await readFile(sessionMigration, 'utf8'))
    account = randomUUID()
    user = randomUUID()
    foreignUser = randomUUID()
    firstPerson = randomUUID()
    secondPerson = randomUUID()
    await fixture.sql().query(
      "insert into auth.users(id,phone,phone_confirmed_at) values($1,'910000008001',now()),($2,'910000008002',now())",
      [user, foreignUser],
    )
    await fixture.sql().query('insert into accounts(id) values($1)', [account])
    await fixture.sql().query(
      "insert into profiles(user_id,account_id,account_role) values($1,$3,'viewer'),($2,$3,'viewer')",
      [user, foreignUser, account],
    )
    await fixture.sql().query(
      "insert into public.whatsmedi_persons(id,display_name) values($1,'SYNTHETIC session one'),($2,'SYNTHETIC session two')",
      [firstPerson, secondPerson],
    )
    await fixture.sql().query(
      "insert into public.whatsmedi_person_accounts(account_id,person_id,status) values($1,$2,'active'),($1,$3,'active')",
      [account, firstPerson, secondPerson],
    )
    await fixture.sql().query(
      `insert into public.whatsmedi_person_authorizations(account_id,person_id,actor_type,actor_id,purpose,relationship,status)
       values($1,$2,'patient',$3::text,'care_coordination','self','active'),
             ($1,$4,'patient',$3::text,'care_coordination','dependant','active')`,
      [account, firstPerson, user, secondPerson],
    )
  }, 30_000)

  afterAll(async () => {
    if (fixture) await fixture.close()
  })

  it('stores one opaque, idempotent active selection and supersedes only another verified selection', async () => {
    const firstHash = hash('b')
    const first = await issue(firstPerson, `session-${randomUUID()}`, firstHash)
    expect(first).toMatchObject({ replayed: false })
    const replayKey = `session-replay-${randomUUID()}`
    const replayExpiry = validExpiry()
    const replayFirst = await issue(firstPerson, replayKey, hash('c'), replayExpiry)
    const replay = await issue(firstPerson, replayKey, hash('c'), replayExpiry)
    expect(replay).toMatchObject({ sessionId: replayFirst.sessionId, replayed: true })

    const second = await issue(secondPerson, `session-${randomUUID()}`, hash('d'))
    expect(second).toMatchObject({ replayed: false })
    const active = await fixture.sql().query<{ person_id: string; status: string }>(
      `select person_id,status from public.whatsmedi_seeker_person_sessions
       where account_id=$1 and user_id=$2 and purpose='care_coordination' order by created_at`,
      [account, user],
    )
    expect(active.rows.filter((row) => row.status === 'active')).toEqual([
      { person_id: secondPerson, status: 'active' },
    ])
    await fixture.reopen()
    expect((await resolve(user, hash('d')))?.personId).toBe(secondPerson)
  })

  it('does not let a foreign actor, revoked consent, or a forged person produce context', async () => {
    const sessionHash = hash('e')
    await issue(firstPerson, `session-${randomUUID()}`, sessionHash)
    expect(await resolve(foreignUser, sessionHash)).toBeNull()
    expect((await resolve(user, sessionHash))?.personId).toBe(firstPerson)

    await fixture.sql().query(
      `update public.whatsmedi_person_authorizations
       set status='revoked' where account_id=$1 and person_id=$2 and actor_id=$3::text
         and purpose='care_coordination'`,
      [account, firstPerson, user],
    )
    expect(await resolve(user, sessionHash)).toBeNull()
    const states = await fixture.sql().query<{ status: string; event: string }>(
      `select s.status,a.event from public.whatsmedi_seeker_person_sessions s
       join public.whatsmedi_seeker_person_session_audit a on a.session_id=s.id
       where s.account_id=$1 and s.session_hash=$2 order by a.id`,
      [account, sessionHash],
    )
    expect(states.rows).toContainEqual({ status: 'revoked', event: 'authorization_lost' })
  })

  it('keeps the session tables and RPCs service-role-only and audit append-only', async () => {
    const privileges = await fixture.sql().query<{ anon: boolean; authenticated: boolean; service: boolean }>(
      `select
        has_function_privilege('anon','public.whatsmedi_seeker_person_session_resolve(uuid,uuid,text,text)','execute') anon,
        has_function_privilege('authenticated','public.whatsmedi_seeker_person_session_resolve(uuid,uuid,text,text)','execute') authenticated,
        has_function_privilege('service_role','public.whatsmedi_seeker_person_session_resolve(uuid,uuid,text,text)','execute') service`,
    )
    expect(privileges.rows).toEqual([{ anon: false, authenticated: false, service: true }])
    await expect(
      fixture.sql().exec(`update public.whatsmedi_seeker_person_session_audit set event='resolved'`),
    ).rejects.toThrow(/append-only/i)
  })
})
