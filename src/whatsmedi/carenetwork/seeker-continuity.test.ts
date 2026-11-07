import { describe, expect, it } from 'vitest'
import { deriveSeekerContinuity } from './seeker-continuity'

const base = { kind: 'request', title: 'Provider response', sourceType: 'SERVICE_REQUEST' as const, recordedAt: '2026-11-07T00:00:00Z', actionable: true, provenance: 'provider_state' }

describe('seeker continuity derivation', () => {
  it('derives deterministic now/next/later buckets with provenance', () => {
    const result = deriveSeekerContinuity('person-1', [
      { ...base, id: 'a', priority: 10 },
      { ...base, id: 'b', priority: 5, bucket: 'next', actionable: true },
      { ...base, id: 'c', priority: 1, bucket: 'later', actionable: false, sourceType: 'FOLLOW_UP', provenance: 'crm_follow_up' },
    ])
    expect(result.now.map((item) => item.id)).toEqual(['a'])
    expect(result.next.map((item) => item.id)).toEqual(['b'])
    expect(result.later.map((item) => item.id)).toEqual(['c'])
    expect(result.provenance).toEqual(expect.arrayContaining([{ sourceType: 'FOLLOW_UP', sourceId: undefined, provenance: 'crm_follow_up' }]))
  })

  it('does not emit items without provenance', () => {
    const result = deriveSeekerContinuity('person-1', [{ ...base, id: 'unknown', priority: 1, provenance: ' ' }])
    expect(result.now).toEqual([])
    expect(result.next).toEqual([])
    expect(result.later).toEqual([])
  })
})
