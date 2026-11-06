import { describe, expect, it } from 'vitest'
import { authorizeRepeatRequest, createIdempotentRefillRequest, createNewRequestFromCompletedOrder } from './refill-reorder'

const prior = { orderId: 'order-1', requestId: 'request-1', providerId: 'provider-1', items: ['medicine-a'], prescriptionReference: 'rx-1', eligible: true, ownerAccountId: 'account-a' }

describe('truthful Pharmacy refill/reorder', () => {
  it('creates a new draft with explicit provenance and current-need confirmation', () => {
    const draft = createNewRequestFromCompletedOrder(prior, 'account-a', 'REORDER', true, 'request-2')
    expect(draft).toMatchObject({ requestId: 'request-2', sourceOrderId: 'order-1', sourceRequestId: 'request-1', sourceType: 'REORDER', state: 'DRAFT' })
    expect(draft.requestId).not.toBe(prior.requestId)
  })
  it('never silently reopens an order or submits without current need', () => {
    expect(() => createNewRequestFromCompletedOrder(prior, 'account-a', 'REFILL', false, 'request-2')).toThrow('current_need_confirmation_required')
    expect(() => createNewRequestFromCompletedOrder({ ...prior, eligible: false }, 'account-a', 'REORDER', true, 'request-2')).toThrow('order_reference_denied')
  })
  it('denies foreign order references', () => { expect(() => createNewRequestFromCompletedOrder(prior, 'account-b', 'REORDER', true, 'request-2')).toThrow('order_reference_denied') })
  it('replays the same new request for the same idempotency key', () => {
    const first = createIdempotentRefillRequest(prior, 'account-a', 'REFILL', true, 'key-1', 'request-2')
    const replay = createIdempotentRefillRequest(prior, 'account-a', 'REFILL', true, 'key-1', 'request-3', [first])
    expect(replay).toEqual(first)
    expect(replay.requestId).not.toBe(prior.requestId)
  })
  it('requires exact source lineage, committed state and current Pharmacy eligibility', () => {
    const valid = { sourceOrderId: 'order-1', sourceRequestId: 'request-1', origin: 'REORDER' as const, currentNeedConfirmed: true, idempotencyKey: 'key', actorAccountId: 'account-a', committed: true, providerEligible: true }
    expect(() => authorizeRepeatRequest(valid, prior)).not.toThrow()
    expect(() => authorizeRepeatRequest({ ...valid, sourceRequestId: 'other' }, prior)).toThrow('source_request_mismatch')
    expect(() => authorizeRepeatRequest({ ...valid, committed: false }, prior)).toThrow('source_order_not_qualified')
  })
})
