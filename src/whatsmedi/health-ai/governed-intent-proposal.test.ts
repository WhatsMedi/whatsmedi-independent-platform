import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { SupabaseClient } from '@supabase/supabase-js'
import { authorizeAccountAccess, type AccountAuthorization } from '../operations/account-authorization'
import { createActionDatabase } from '../medcaregpt/testing/action-database'
import { GovernedActionProposalService } from '../medcaregpt/proposal-lifecycle'
import { SqlGovernedActionProposalRepository, type ProposalSql } from '../medcaregpt/proposal-repository'
import { HealthContextAccessPolicy } from '../health-context/access-policy'
import { HealthContextAuthorizationPolicy } from '../health-context/authorization-policy'
import { HealthContextService } from '../health-context/service'
import type { HealthContextRepository } from '../health-context/repository'
import type { PersonId } from '../identity/types'
import { GovernedStructuredIntentProposalService } from './governed-intent-proposal'

const accountA = '10000000-0000-4000-8000-0000000000c1'
const accountB = '10000000-0000-4000-8000-0000000000c2'
const personA = '20000000-0000-4000-8000-0000000000c1' as PersonId
const personB = '20000000-0000-4000-8000-0000000000c2' as PersonId
const ownerA = '30000000-0000-4000-8000-0000000000c1'
const ownerB = '30000000-0000-4000-8000-0000000000c2'

type Profile = { user_id: string; account_id: string; account_role: 'owner' | 'admin' | 'agent' | 'viewer' }
const profiles: readonly Profile[] = [
  { user_id: ownerA, account_id: accountA, account_role: 'owner' },
  { user_id: ownerB, account_id: accountB, account_role: 'owner' },
]

function authClient() {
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

async function authorize(userId: string, accountId: string) {
  return authorizeAccountAccess(authClient(), { userId, requestedAccountId: accountId, minimumRole: 'agent' })
}

let fixture: Awaited<ReturnType<typeof createActionDatabase>>
let owner: AccountAuthorization
let foreignOwner: AccountAuthorization

function proposalService() {
  return new GovernedActionProposalService(
    new SqlGovernedActionProposalRepository(fixture.sql() as unknown as ProposalSql),
  )
}

async function trustedContext() {
  const repository: HealthContextRepository = {
    getPersonAccountMembership: async () => 'active',
    getAuthorization: async () => null,
    getHealthContextItems: async () => [],
  }
  return new HealthContextService(
    repository,
    new HealthContextAccessPolicy(),
    new HealthContextAuthorizationPolicy(repository),
  ).getContext({
    accountId: accountA,
    personId: personA,
    actorType: 'patient',
    actorId: personA,
    purpose: 'clinical_conversation',
  })
}

function input(context: Awaited<ReturnType<typeof trustedContext>>, key: string, modelOutput: unknown = {
  schemaVersion: 'whatsmedi.intent.v1', intent: 'diagnostic',
}) {
  return {
    authority: owner,
    healthContext: context,
    modelOutput,
    sourceEventId: `model-event-${key}`,
    requestId: `conversation-${key}`,
    correlationId: `correlation-${key}`,
    idempotencyKey: `intent-key-${key}`,
  }
}

beforeAll(async () => {
  fixture = await createActionDatabase()
  await fixture.sql().exec('create table public.profiles (user_id uuid primary key references auth.users(id), account_id uuid not null references public.accounts(id), account_role text not null);')
  await fixture.sql().exec(await readFile(join(process.cwd(), 'supabase/migrations/20261103153000_governed_ai_action_proposals.sql'), 'utf8'))
  for (const id of [ownerA, ownerB]) await fixture.sql().query('insert into auth.users(id) values($1)', [id])
  await fixture.sql().query('insert into accounts(id) values($1),($2)', [accountA, accountB])
  for (const profile of profiles)
    await fixture.sql().query('insert into profiles(user_id,account_id,account_role) values($1,$2,$3)', [profile.user_id, profile.account_id, profile.account_role])
  await fixture.sql().query('insert into whatsmedi_persons(id,display_name) values($1,$2),($3,$4)', [personA, 'Synthetic A', personB, 'Synthetic B'])
  await fixture.sql().query('insert into whatsmedi_person_accounts(account_id,person_id) values($1,$2),($3,$4)', [accountA, personA, accountB, personB])
  await fixture.sql().query("insert into whatsmedi_person_authorizations(account_id,person_id,actor_type,actor_id,purpose,relationship) values($1,$2,'provider',$3,'care_coordination','synthetic-test')", [accountA, personA, ownerA])
  owner = await authorize(ownerA, accountA)
  foreignOwner = await authorize(ownerB, accountB)
}, 30000)

afterAll(async () => { await fixture?.close() })

describe('governed structured intent proposal boundary', () => {
  it('turns a trusted, validated intent into a durable pending-review proposal without execution', async () => {
    const context = await trustedContext()
    const service = new GovernedStructuredIntentProposalService(proposalService())
    const first = await service.submit(input(context, 'valid'))
    expect(first).toMatchObject({
      disposition: 'pending_review',
      route: { action: 'governed_medcare' },
      parsedIntent: { intent: 'diagnostic' },
      proposal: { state: 'pending_review', executionReference: null },
    })
    const replay = await service.submit(input(context, 'valid'))
    expect(replay.proposal?.id).toBe(first.proposal?.id)
    const audit = await fixture.sql().query<{ action: string }>('select action from whatsmedi_ai_action_proposal_audit where proposal_id=$1 order by created_at,id', [first.proposal!.id])
    expect(audit.rows.map((row) => row.action)).toEqual(['proposed', 'submitted'])
    expect(JSON.stringify(audit.rows)).not.toContain('executed')
  })

  it('denies forged contexts, cross-tenant authority, revoked consent, and unsafe output before an executable action exists', async () => {
    const context = await trustedContext()
    const service = new GovernedStructuredIntentProposalService(proposalService())
    await expect(service.submit({ ...input({ ...context }, 'forged') })).rejects.toThrow('Trusted Health Context required')
    await expect(service.submit({ ...input(context, 'foreign'), authority: foreignOwner })).rejects.toThrow('Cross-tenant')
    await fixture.sql().query("update whatsmedi_person_authorizations set status='revoked' where account_id=$1 and person_id=$2 and actor_id=$3 and purpose='care_coordination'", [accountA, personA, ownerA])
    await expect(service.submit(input(context, 'revoked'))).rejects.toThrow(/Active purpose consent required/)
    await fixture.sql().query("update whatsmedi_person_authorizations set status='active' where account_id=$1 and person_id=$2 and actor_id=$3 and purpose='care_coordination'", [accountA, personA, ownerA])
    const withheld = await service.submit(input(context, 'unsafe', { schemaVersion: 'whatsmedi.intent.v1', intent: 'emergency' }))
    expect(withheld).toMatchObject({ disposition: 'withheld', proposal: null, route: { action: 'human_handoff' } })
  })
})
