import type { OrderState, RequestState } from './types';

export const requestTransitions: Partial<
  Record<RequestState, readonly RequestState[]>
> = {
  DRAFT: ['SUBMITTED', 'CANCELLED'],
  SUBMITTED: ['PHARMACIST_REVIEW', 'CANCELLED'],
  PHARMACIST_REVIEW: ['CLARIFICATION_REQUIRED', 'STOCK_CHECK', 'REJECTED'],
  CLARIFICATION_REQUIRED: ['SUBMITTED', 'CANCELLED'],
  STOCK_CHECK: ['QUOTE_PREPARATION', 'OUT_OF_STOCK', 'REJECTED'],
  QUOTE_PREPARATION: ['QUOTE_SENT', 'CANCELLED'],
  QUOTE_SENT: [
    'QUOTE_PREPARATION',
    'CUSTOMER_APPROVED',
    'EXPIRED',
    'CANCELLED',
  ],
  CUSTOMER_APPROVED: ['CONVERTED_TO_ORDER', 'CANCELLED'],
};
export const orderTransitions: Partial<
  Record<OrderState, readonly OrderState[]>
> = {
  APPROVED: ['PAYMENT_MODE_SELECTED', 'CANCELLED'],
  PAYMENT_MODE_SELECTED: ['PICKING', 'PAYMENT_FAILED', 'CANCELLED'],
  PICKING: ['PHARMACIST_FINAL_CHECK', 'SUPPORT_HOLD', 'CANCELLED'],
  PHARMACIST_FINAL_CHECK: ['INVOICED', 'SUPPORT_HOLD'],
  INVOICED: ['PACKED', 'SUPPORT_HOLD'],
  PACKED: ['READY_FOR_DISPATCH', 'SUPPORT_HOLD'],
  READY_FOR_DISPATCH: ['DISPATCHED', 'SUPPORT_HOLD'],
  DISPATCHED: ['OUT_FOR_DELIVERY', 'DELIVERY_FAILED'],
  OUT_FOR_DELIVERY: ['DELIVERED', 'DELIVERY_FAILED'],
  DELIVERED: ['COMPLETED', 'RETURNED'],
  DELIVERY_FAILED: ['OUT_FOR_DELIVERY', 'RTS'],
  RTS: ['RETURNED'],
  PAYMENT_FAILED: ['PAYMENT_MODE_SELECTED', 'CANCELLED'],
  // Holds require a separately governed recovery command; arbitrary resume is forbidden.
};
export function assertTransition<S extends string>(
  graph: Partial<Record<S, readonly S[]>>,
  from: S,
  to: S
) {
  if (!graph[from]?.includes(to))
    throw new Error(`Invalid transition ${from} → ${to}`);
}
