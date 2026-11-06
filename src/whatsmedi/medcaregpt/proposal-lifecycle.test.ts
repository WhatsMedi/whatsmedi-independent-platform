import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { SupabaseClient } from '@supabase/supabase-js'
import { authorizeAccountAccess, type AccountAuthorization } from '../operations/account-authorization'
import { createActionDatabase } from './testing/action-database'
import { GovernedActionProposalService } from './proposal-lifecycle'
import { SqlGovernedActionProposalRepository, type ProposalSql } from './proposal-repository'

const accountA = '10000000-0000-4000-8000-0000000000a1'
const accountB = '10000000-0000-4000-8000-0000000000a2'
const personA = '20000000-0000-4000-8000-0000000000a1'
const personB = '20000000-0000-4000-8000-0000000000a2'
const proposerId = '30000000-0000-4000-8000-0000000000a1'
const reviewerId = '30000000-0000-4000-8000-0000000000a2'
const tenantBUserId = '30000000-0000-4000-8000-0000000000a3'

type Profile = { user_id: string; account_id: string; account_role: 'owner' | 'admin' | 'agent' | 'viewer' }

function authClient(profiles: readonly Profile[]) {
  return {
    from() {
      const filters = new Map<string, string>()
      const query = {
        select: () => query,
        eq: (key: string, value: string) => {
          filters.set(key, value)
          return query
        },
        maybeSingle: async () => ({
          data: profiles.find((profile) => [...filters].every(([key, value]) => profile[key as keyof Profile] === value)) ?? null,
          error: null,
        }),
      }
      return query
    },
  } as unknown as SupabaseClient
}

const profiles: Profile[] = [
  { user_id: proposerId, account_id: accountA, account_role: 'owner' },
  { user_id: reviewerId, account_id: accountA, account_role: 'admin' },
  { user_id: tenantBUserId, account_id: accountB, account_role: 'owner' },
]

async function authorize(userId: string, accountId: string) {
  return authorizeAccountAccess(authClient(profiles), {
    userId,
    requestedAccountId: accountId,
    minimumRole: 'agent',
  })
}

let fixture: Awaited<ReturnType<typeof createActionDatabase>>
let proposer: AccountAuthorization
let reviewer: AccountAuthorization
let tenantB: AccountAuthorization

function service() {
  return new GovernedActionProposalService(
    new SqlGovernedActionProposalRepository(fixture.sql() as unknown as ProposalSql),
  )
}

function input(key: string) {
  return {
    personId: personA,
    sourceEventId: `event-${key}`,
    requestId: `request-${key}`,
    actionId: 'care.followup.propose',
    capability: 'care_followup',
    correlationId: `correlation-${key}`,
    idempotencyKey: `idempotency-${key}`,
    proposedInput: { message: 'synthetic confidential proposal', key },
  }
}

beforeAll(async () => {
  fixture = await createActionDatabase()
  await fixture.sql().exec(`
    create table public.profiles (
      user_id uuid primary key references auth.users(id),
      account_id uuid not null references public.accounts(id),
      account_role text not null
    );
  `)
  await fixture.sql().exec(await readFile(join(process.cwd(), 'supabase/migrations/20261103153000_governed_ai_action_proposals.sql'), 'utf8'))
  for (const id of [proposerId, reviewerId, tenantBUserId])
    await fixture.sql().query('insert into auth.users(id) values($1)', [id])
  for (const id of [accountA, accountB])
    await fixture.sql().query('insert into accounts(id) values($1)', [id])
  for (const row of profiles)
    await fixture.sql().query('insert into profiles(user_id,account_id,account_role) values($1,$2,$3)', [row.user_id, row.account_id, row.account_role])
  for (const id of [personA, personB])
    await fixture.sql().query('insert into whatsmedi_persons(id,display_name) values($1,$2)', [id, 'Synthetic only'])
  await fixture.sql().query('insert into whatsmedi_person_accounts(account_id,person_id) values($1,$2),($3,$4)', [accountA, personA, accountB, personB])
  for (const [account, person, actor] of [[accountA, personA, proposerId], [accountA, personA, reviewerId], [accountB, personB, tenantBUserId]])
    await fixture.sql().query("insert into whatsmedi_person_authorizations(account_id,person_id,actor_type,actor_id,purpose,relationship) values($1,$2,'provider',$3,'care_coordination','synthetic-test')", [account, person, actor])
  proposer = await authorize(proposerId, accountA)
  reviewer = await authorize(reviewerId, accountA)
  tenantB = await authorize(tenantBUserId, accountB)
}, 30000)

afterAll(async () => { await fixture?.close() })

describe('governed AI action proposals', () => {
  it('exposes proposal RPCs only to the server role', async () => {
    const permissions = await fixture.sql().query<{ anon: boolean; authenticated: boolean; service: boolean }>(
      "select has_function_privilege('anon','public.whatsmedi_create_action_proposal(uuid,uuid,uuid,jsonb,text)','execute') as anon, has_function_privilege('authenticated','public.whatsmedi_create_action_proposal(uuid,uuid,uuid,jsonb,text)','execute') as authenticated, has_function_privilege('service_role','public.whatsmedi_create_action_proposal(uuid,uuid,uuid,jsonb,text)','execute') as service",
    )
    expect(permissions.rows[0]).toEqual({ anon: false, authenticated: false, service: true })
  })

  it('persists, reloads, independently reviews and records a non-executing outcome', async () => {
    const first = await service().propose(proposer, input('lifecycle'))
    expect(first.state).toBe('proposed')
    const pending = await service().submit(proposer, first.id)
    expect(pending.state).toBe('pending_review')
    await expect(service().review(proposer, first.id, 'approved', 'self approval')).rejects.toThrow(/Independent reviewer/)
    const approved = await service().review(reviewer, first.id, 'approved', 'Independent review accepted')
    expect(approved.state).toBe('approved')
    await fixture.reopen()
    const recovered = await service().read(reviewer, first.id)
    expect(recovered.state).toBe('approved')
    const finished = await service().recordOutcome(reviewer, first.id, 'executed', 'external-authority-001')
    expect(finished).toMatchObject({ state: 'executed', executionReference: 'external-authority-001' })
    const audit = await fixture.sql().query<{ action: string; provenance: unknown }>('select action,provenance from whatsmedi_ai_action_proposal_audit where proposal_id=$1 order by created_at,id', [first.id])
    expect(audit.rows.map((row) => row.action)).toEqual(['proposed', 'submitted', 'approved', 'executed'])
    expect(JSON.stringify(audit.rows)).not.toContain('synthetic confidential proposal')
  })

  it('is idempotent, tenant-isolated, and refuses forged application authority', async () => {
    const first = await service().propose(proposer, input('idempotent'))
    const replay = await service().propose(proposer, input('idempotent'))
    expect(replay.id).toBe(first.id)
    await expect(service().propose(proposer, { ...input('idempotent'), proposedInput: { changed: true } })).rejects.toThrow(/idempotency/i)
    await expect(service().read(tenantB, first.id)).rejects.toThrow(/access denied/i)
    await expect(service().propose({ accountId: accountA, userId: proposerId, role: 'owner' } as AccountAuthorization, input('forged'))).rejects.toThrow(/Application authorization/)
  })

  it('durably expires or revokes before it can enter review', async () => {
    const expired = await service().propose(proposer, input('expired'))
    await fixture.sql().query("update whatsmedi_ai_action_proposals set expires_at=now()-interval '1 second' where id=$1", [expired.id])
    expect((await service().submit(proposer, expired.id)).state).toBe('expired')
    const revoked = await service().propose(proposer, input('revoked'))
    await fixture.sql().query("update whatsmedi_person_authorizations set status='revoked' where account_id=$1 and person_id=$2 and actor_id=$3", [accountA, personA, proposerId])
    expect((await service().submit(proposer, revoked.id)).state).toBe('revoked')
    await fixture.sql().query("update whatsmedi_person_authorizations set status='active' where account_id=$1 and person_id=$2 and actor_id=$3", [accountA, personA, proposerId])
  })

  it('fails closed when proposal persistence is unavailable', async () => {
    const unavailable = new GovernedActionProposalService({
      create: async () => { throw new Error('persistence unavailable') },
      submit: async () => { throw new Error('unreachable') },
      review: async () => { throw new Error('unreachable') },
      complete: async () => { throw new Error('unreachable') },
      revoke: async () => { throw new Error('unreachable') },
      read: async () => { throw new Error('unreachable') },
    })
    await expect(unavailable.propose(proposer, input('unavailable'))).rejects.toThrow('persistence unavailable')
  })
})
