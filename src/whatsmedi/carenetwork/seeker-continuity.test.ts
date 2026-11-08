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

  it('orders competing actionable items deterministically and deduplicates the same source', () => {
    const result = deriveSeekerContinuity('person-1', [
      { ...base, id: 'follow-up-1', kind: 'follow_up', sourceType: 'FOLLOW_UP', sourceId: 'f1', priority: 80, bucket: 'now' },
      { ...base, id: 'provider-1', kind: 'provider', sourceType: 'PROVIDER_DECISION', sourceId: 'p1', priority: 60, bucket: 'now' },
      { ...base, id: 'provider-duplicate', kind: 'provider', sourceType: 'PROVIDER_DECISION', sourceId: 'p1', priority: 10, bucket: 'now' },
      { ...base, id: 'journey-1', kind: 'journey', sourceType: 'SERVICE_REQUEST', sourceId: 'j1', priority: 50, bucket: 'next' },
    ])
    expect(result.now.map((item) => item.id)).toEqual(['follow-up-1', 'provider-1'])
    expect(result.next.map((item) => item.id)).toEqual(['journey-1'])
  })

  it('keeps completed outcomes later than pending work', () => {
    const result = deriveSeekerContinuity('person-1', [
      { ...base, id: 'completed', kind: 'outcome', sourceType: 'OUTCOME', sourceId: 'o1', priority: 10, actionable: false, bucket: 'later' },
      { ...base, id: 'pending', kind: 'journey', sourceType: 'SERVICE_REQUEST', sourceId: 'j1', priority: 90, bucket: 'now' },
    ])
    expect(result.now.map((item) => item.id)).toEqual(['pending'])
    expect(result.later.map((item) => item.id)).toEqual(['completed'])
  })

  it('is stable across input order and keeps different source systems distinct', () => {
    const inputs = [
      { ...base, id: 'b', sourceId: 'shared', priority: 40 },
      { ...base, id: 'a', sourceId: 'shared', priority: 40 },
      { ...base, id: 'report', sourceType: 'REPORT' as const, sourceId: 'shared', priority: 20 },
    ]
    const first = deriveSeekerContinuity('person-1', inputs, 'fixed')
    expect(first.now.map(item => item.id)).toEqual(['a', 'report'])
    expect(deriveSeekerContinuity('person-1', [...inputs].reverse(), 'fixed')).toEqual(first)
  })
})
