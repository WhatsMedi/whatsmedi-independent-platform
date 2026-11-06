import { describe, expect, it } from 'vitest'
import { newestFirst, qualifiesAsOrder } from './order-qualification'

describe('canonical Pharmacy order qualification', () => {
  it('excludes drafts, review-only and unaccepted quotes', () => {
    expect(qualifiesAsOrder('DRAFT', null)).toBe(false)
    expect(qualifiesAsOrder('PHARMACIST_REVIEW', 1)).toBe(false)
    expect(qualifiesAsOrder('QUOTED', 1)).toBe(false)
    expect(qualifiesAsOrder('COD_CONFIRMED', null)).toBe(false)
  })
  it('includes committed accepted transactions', () => { expect(qualifiesAsOrder('COD_CONFIRMED', 1)).toBe(true); expect(qualifiesAsOrder('COMPLETED', 2)).toBe(true); expect(qualifiesAsOrder('EXCEPTION', 1)).toBe(true) })
  it('sorts by authoritative creation timestamp newest first', () => { expect(newestFirst([{ createdAt: '2026-01-01' }, { createdAt: '2026-02-01' }]).map((row) => row.createdAt)).toEqual(['2026-02-01', '2026-01-01']) })
})
