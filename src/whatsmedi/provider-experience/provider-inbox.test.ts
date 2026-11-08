import { describe, expect, it } from 'vitest'
import { countProviderInbox, projectProviderInbox, readProviderInbox } from './provider-inbox'

const row = (patch: Record<string, unknown> = {}) => ({ sourceType: 'PHARMACY' as const, sourceId: 'r1', providerId: 'p1', sourceState: 'PENDING', createdAt: '2026-11-07T00:00:00Z', updatedAt: '2026-11-07T01:00:00Z', provenance: 'pharmacy_request', state: 'PENDING', ...patch })

describe('unified provider inbox projection', () => {
  it('normalizes, preserves source truth and deterministically prioritizes work', () => {
    const result = projectProviderInbox([row({ actionRequiredBy: 'PROVIDER', priority: 90 }), row({ sourceType: 'FOLLOW_UP', sourceId: 'f1', state: 'DUE', actionRequiredBy: 'PROVIDER', priority: 80 })])
    expect(result.map((item) => item.state)).toEqual(['NEW', 'FOLLOW_UP_DUE'])
    expect(result[0]).toMatchObject({ sourceId: 'r1', sourceState: 'PENDING', actionRequiredBy: 'PROVIDER' })
  })

  it('deduplicates the same logical source without mutating source states', () => {
    const result = projectProviderInbox([row({ priority: 10 }), row({ priority: 80, state: 'REVIEW_REQUIRED' })])
    expect(result).toHaveLength(1)
    expect(result[0]).toMatchObject({ itemId: 'PHARMACY:r1', sourceState: 'PENDING', state: 'REVIEW_REQUIRED' })
  })

  it('keeps foreign/unauthorized filtering outside the projection boundary', () => {
    const result = projectProviderInbox([row({ providerId: 'authorized-provider' })])
    expect(result[0].providerId).toBe('authorized-provider')
  })

  it('keeps unsupported source failures explicit and does not fabricate work', async () => {
    const db = { rpc: async () => ({ data: [], error: null }) } as never
    const read = await readProviderInbox(db, { accountId: 'a', userId: 'u', role: 'agent' } as never, 'p1')
    expect(read.items).toEqual([])
    expect(read.partial).toBe(true)
    expect(read.sources.find((source) => source.source === 'DIAGNOSTICS')?.status).toBe('UNAVAILABLE')
  })

  it('derives workspace counts from the unified item set', () => {
    const items = projectProviderInbox([row({ actionRequiredBy: 'PROVIDER', state: 'IN_PROGRESS' }), row({ sourceId: 'f', state: 'DUE' })])
    expect(countProviderInbox(items)).toMatchObject({ totalActionable: 1, inProgress: 1, followUpDue: 1 })
  })
})
