import { describe, expect, it } from 'vitest'
import { selectExactQuote } from './quote-selection'

const option = { requestId: 'request-1', providerId: 'provider-a', invitationState: 'RESPONDED' as const, quoteReference: 'quote-a', quoteVersion: 2, expiresAt: '2030-01-01T00:00:00Z', current: true }

describe('exact Pharmacy quote selection', () => {
  it('requires request, provider, reference and version to match', () => { expect(selectExactQuote([option], { requestId: 'request-1', providerId: 'provider-a', quoteReference: 'quote-a', quoteVersion: 2 }, new Date('2029-01-01'))).toEqual(option) })
  it('denies stale, expired and terminal options', () => {
    expect(() => selectExactQuote([option], { ...option, quoteVersion: 1 }, new Date('2029-01-01'))).toThrow('quote_selection_denied')
    expect(() => selectExactQuote([{ ...option, expiresAt: '2020-01-01T00:00:00Z' }], option, new Date('2029-01-01'))).toThrow('quote_selection_denied')
    expect(() => selectExactQuote([{ ...option, invitationState: 'TIMED_OUT' }], option, new Date('2029-01-01'))).toThrow('quote_selection_denied')
  })
})
