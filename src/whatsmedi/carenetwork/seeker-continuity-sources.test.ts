import { beforeEach, describe, expect, it, vi } from 'vitest'
import { loadActiveJourneySources, loadOutcomeSources, loadProviderRelationshipSources, loadReportSources } from './seeker-continuity-service'

const state = vi.hoisted(() => ({ rows: [] as Record<string, unknown>[], error: null as unknown, calls: [] as unknown[][] }))
vi.mock('@/lib/auth/seeker', () => ({ requireAuthenticatedSeeker: vi.fn() }))
vi.mock('@/lib/flows/admin-client', () => ({ supabaseAdmin: () => ({ from: (table: string) => {
  state.calls.push(['from', table])
  const query = {
    select(columns: string) { state.calls.push(['select', columns]); return query },
    eq(column: string, value: string) { state.calls.push(['eq', column, value]); return query },
    in(column: string, values: string[]) { state.calls.push(['in', column, values]); return query },
    then(resolve: (value: unknown) => unknown) { return Promise.resolve(resolve({ data: state.rows, error: state.error })) },
  }
  return query
} }) }))
const seeker = { authUserId: 'user', accountId: 'account', personId: 'person' }
beforeEach(() => { state.rows = []; state.error = null; state.calls = [] })

describe('continuity canonical database sources', () => {
  it('reads persisted journey state and keeps commitments in Today', async () => {
    state.rows = [{ id: 'j1', state: 'ACTION_PENDING', definition_code: 'consultation', updated_at: '2026-11-07T00:00:00Z' }]
    expect(await loadActiveJourneySources(seeker)).toMatchObject([{ id: 'journey:j1', summary: 'ACTION_PENDING', bucket: 'now' }])
    expect(state.calls).toContainEqual(['select', 'id,state,definition_code,updated_at'])
    expect(state.calls).toContainEqual(['eq', 'account_id', 'account'])
    expect(state.calls).toContainEqual(['eq', 'person_id', 'person'])
  })
  it('reads the Health OS document table without claiming clinical verification', async () => {
    state.rows = [{ id: 'd1', document_type: 'report', extraction_status: 'failed', verification_status: 'unverified' }]
    expect(await loadReportSources(seeker)).toMatchObject([{ title: 'Report processing failed', provenance: 'whatsmedi_health_documents', bucket: 'now' }])
    expect(state.calls).toContainEqual(['from', 'whatsmedi_health_documents'])
  })
  it('uses recorded/closed outcome states', async () => {
    await loadOutcomeSources(seeker)
    expect(state.calls).toContainEqual(['in', 'status', ['recorded', 'closed']])
  })
  it('keeps appointment-based relationships uniquely addressable', async () => {
    state.rows = [{id:'a1',provider_id:'same-provider'},{id:'a2',provider_id:'same-provider'}]
    expect((await loadProviderRelationshipSources(seeker)).map(item => item.id)).toEqual(['provider:a1','provider:a2'])
  })
  it('does not report an unreadable source as an empty health record', async () => {
    state.error = { code: '42703', message: 'column unavailable' }
    await expect(loadActiveJourneySources(seeker)).rejects.toThrow('Continuity source unavailable')
  })
})
