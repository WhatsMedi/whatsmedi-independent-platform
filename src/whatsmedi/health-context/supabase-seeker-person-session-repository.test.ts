import { randomUUID } from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'
import { authorizeAccountAccess } from '../operations/account-authorization'
import { SeekerPersonContextService, type ResolvedSeekerPersonSubject } from './seeker-person-context'
import { SeekerPersonSessionError } from './seeker-person-session'
import { SupabaseSeekerPersonSessionRepository } from './supabase-seeker-person-session-repository'

const purpose = 'care_coordination' as const

function accountClient(accountId: string) {
  const row = { account_id: accountId, account_role: 'viewer' }
  const maybeSingle = vi.fn(async () => ({ data: row, error: null }))
  const eq = vi.fn(() => ({ eq, maybeSingle }))
  const select = vi.fn(() => ({ eq }))
  return { from: vi.fn(() => ({ select })) }
}

function rpcClient(result: unknown = { expiresAt: new Date(Date.now() + 60_000).toISOString() }) {
  const rpc = vi.fn(async () => ({ data: result, error: null }))
  return { rpc }
}

async function context() {
  const accountId = randomUUID()
  const userId = randomUUID()
  const actor = await authorizeAccountAccess(accountClient(accountId) as never, { userId, minimumRole: 'viewer' })
  const subject = {
    accountId,
    actorUserId: userId,
    personId: randomUUID() as never,
    relationship: 'self' as const,
    relationshipVersion: 1,
    permittedScopes: [],
    consent: { purpose, status: 'active' as const, expiresAt: null },
    provenance: 'authenticated_seeker_binding' as const,
  } satisfies ResolvedSeekerPersonSubject
  return {
    actor,
    context: await new SeekerPersonContextService({ resolveActiveSubject: async () => subject }).resolve(actor, purpose),
  }
}

describe('SupabaseSeekerPersonSessionRepository', () => {
  it('uses a trusted context only for issue and omits person authority on resolve', async () => {
    const { actor, context: seeker } = await context()
    const client = rpcClient()
    const repository = new SupabaseSeekerPersonSessionRepository(client as never)
    await repository.issue({
      actor,
      context: seeker,
      commandKey: `session-${randomUUID()}`,
      sessionHash: 'a'.repeat(64),
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    })
    expect(client.rpc).toHaveBeenLastCalledWith(
      'whatsmedi_seeker_person_session_issue',
      expect.objectContaining({
        p_account: actor.accountId,
        p_actor: actor.userId,
        p_person: seeker.personId,
        p_purpose: purpose,
      }),
    )

    await repository.resolve({ actor, purpose, sessionHash: 'b'.repeat(64) })
    const calls = client.rpc.mock.calls as unknown as Array<
      [string, Record<string, unknown>]
    >
    const resolveCall = calls.at(-1)!
    expect(resolveCall[0]).toBe('whatsmedi_seeker_person_session_resolve')
    expect(resolveCall[1]).toEqual({
      p_account: actor.accountId,
      p_actor: actor.userId,
      p_purpose: purpose,
      p_session_hash: 'b'.repeat(64),
    })
    expect(JSON.stringify(resolveCall[1])).not.toContain('person')
  })

  it('rejects forged contexts and maps RPC failure to a typed server error', async () => {
    const { actor } = await context()
    const unavailable = {
      rpc: vi.fn(async () => ({ data: null, error: { code: 'P0001' } })),
    }
    const repository = new SupabaseSeekerPersonSessionRepository(unavailable as never)
    await expect(repository.resolve({ actor, purpose, sessionHash: 'c'.repeat(64) })).rejects.toBeInstanceOf(SeekerPersonSessionError)
    await expect(
      repository.issue({
        actor,
        context: { accountId: actor.accountId } as never,
        commandKey: `session-${randomUUID()}`,
        sessionHash: 'd'.repeat(64),
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
      }),
    ).rejects.toBeInstanceOf(SeekerPersonSessionError)
  })
})
