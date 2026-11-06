export type RefillSource = 'REFILL' | 'REORDER'
export type PriorOrderReference = { orderId: string; requestId: string; providerId: string; items: string[]; prescriptionReference?: string | null; eligible: boolean; ownerAccountId: string }
export type RepeatAuthorization = { sourceOrderId: string; sourceRequestId?: string; origin: RefillSource; currentNeedConfirmed: boolean; idempotencyKey: string; actorAccountId: string; committed: boolean; providerEligible: boolean }

export function authorizeRepeatRequest(input: RepeatAuthorization, prior: PriorOrderReference): void {
  if (input.actorAccountId !== prior.ownerAccountId || input.sourceOrderId !== prior.orderId) throw new Error('order_reference_denied')
  if (input.sourceRequestId !== undefined && input.sourceRequestId !== prior.requestId) throw new Error('source_request_mismatch')
  if (!input.currentNeedConfirmed) throw new Error('current_need_confirmation_required')
  if (!input.idempotencyKey.trim()) throw new Error('idempotency_key_required')
  if (!input.committed) throw new Error('source_order_not_qualified')
  if (!input.providerEligible || !prior.eligible) throw new Error('pharmacy_ineligible')
}
export type NewPharmacyRequestDraft = { requestId: string; idempotencyKey?: string; sourceOrderId: string; sourceRequestId: string; sourceType: RefillSource; providerId: string; items: string[]; confirmedCurrentNeed: boolean; state: 'DRAFT' }

export function createIdempotentRefillRequest(prior: PriorOrderReference, actorAccountId: string, sourceType: RefillSource, confirmedCurrentNeed: boolean, idempotencyKey: string, requestId: string, existing: NewPharmacyRequestDraft[] = []): NewPharmacyRequestDraft {
  if (!idempotencyKey.trim()) throw new Error('idempotency_key_required')
  const replay = existing.find((draft) => draft.sourceOrderId === prior.orderId && draft.sourceType === sourceType && draft.idempotencyKey === idempotencyKey)
  if (replay) return replay
  return { ...createNewRequestFromCompletedOrder(prior, actorAccountId, sourceType, confirmedCurrentNeed, requestId), idempotencyKey }
}

export function createNewRequestFromCompletedOrder(prior: PriorOrderReference, actorAccountId: string, sourceType: RefillSource, confirmedCurrentNeed: boolean, requestId: string, items = prior.items): NewPharmacyRequestDraft {
  if (!prior.eligible || prior.ownerAccountId !== actorAccountId) throw new Error('order_reference_denied')
  if (!confirmedCurrentNeed || items.length === 0) throw new Error('current_need_confirmation_required')
  return { requestId, sourceOrderId: prior.orderId, sourceRequestId: prior.requestId, sourceType, providerId: prior.providerId, items: [...items], confirmedCurrentNeed: true, state: 'DRAFT' }
}
