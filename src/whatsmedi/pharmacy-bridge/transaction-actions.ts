import { createHash, randomUUID } from 'node:crypto';
import { BridgeError, digest, isUuid } from './authority';

export type FulfilmentStage =
  | 'PICKING'
  | 'PHARMACIST_FINAL_CHECK'
  | 'INVOICED'
  | 'PACKED'
  | 'READY_FOR_DISPATCH'
  | 'DISPATCHED'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED';
export type ExceptionCode =
  | 'OUT_OF_STOCK'
  | 'RX_CLARIFICATION'
  | 'PAYMENT_FAILED'
  | 'DELIVERY_FAILED'
  | 'RTS'
  | 'RETURNED'
  | 'SUPPORT_HOLD'
  | 'CANCELLED';
export type ProviderTransactionAction =
  | { action: 'quote'; requestId: string; quote: QuoteInput }
  | {
      action: 'payment-confirmation';
      requestId: string;
      method: 'COD' | 'EXTERNAL_CONFIRMED';
      reference: string;
    }
  | {
      action: 'fulfilment';
      requestId: string;
      stage: FulfilmentStage;
      evidence: Record<string, unknown>;
    }
  | {
      action: 'exception';
      requestId: string;
      code: ExceptionCode;
      reason: string;
      recoverable: boolean;
    }
  | { action: 'complete'; requestId: string; evidence: Record<string, unknown> };
export type QuoteInput = {
  reference: string;
  version: number;
  currency: 'INR';
  totalMinor: number;
  expiresAt: string;
};
const quoteReference = /^[A-Z0-9][A-Z0-9-]{3,79}$/;
const paymentReference = /^[A-Z0-9][A-Z0-9._/-]{3,119}$/i;
function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new BridgeError('invalid_transaction_action', 400);
  return value as Record<string, unknown>;
}
function reqId(value: unknown) {
  if (!isUuid(value)) throw new BridgeError('request_required', 400);
  return value;
}
export function parseProviderTransactionAction(value: unknown): ProviderTransactionAction {
  const input = object(value),
    requestId = reqId(input.requestId);
  if (input.action === 'quote') {
    const q = object(input.quote),
      expiresAt = typeof q.expiresAt === 'string' ? q.expiresAt : '';
    if (
      typeof q.reference !== 'string' ||
      !quoteReference.test(q.reference) ||
      !Number.isInteger(q.version) ||
      Number(q.version) < 1 ||
      q.currency !== 'INR' ||
      !Number.isSafeInteger(q.totalMinor) ||
      Number(q.totalMinor) <= 0 ||
      !Number.isFinite(Date.parse(expiresAt)) ||
      Date.parse(expiresAt) <= Date.now()
    )
      throw new BridgeError('invalid_quote', 400);
    return {
      action: 'quote',
      requestId,
      quote: {
        reference: q.reference,
        version: Number(q.version),
        currency: 'INR',
        totalMinor: Number(q.totalMinor),
        expiresAt,
      },
    };
  }
  if (input.action === 'payment-confirmation') {
    if (
      (input.method !== 'COD' && input.method !== 'EXTERNAL_CONFIRMED') ||
      typeof input.reference !== 'string' ||
      !paymentReference.test(input.reference)
    )
      throw new BridgeError('invalid_payment_confirmation', 400);
    return {
      action: 'payment-confirmation',
      requestId,
      method: input.method,
      reference: input.reference,
    };
  }
  if (input.action === 'fulfilment') {
    const stages: FulfilmentStage[] = [
      'PICKING',
      'PHARMACIST_FINAL_CHECK',
      'INVOICED',
      'PACKED',
      'READY_FOR_DISPATCH',
      'DISPATCHED',
      'OUT_FOR_DELIVERY',
      'DELIVERED',
    ];
    if (!stages.includes(input.stage as FulfilmentStage))
      throw new BridgeError('invalid_fulfilment_stage', 400);
    return {
      action: 'fulfilment',
      requestId,
      stage: input.stage as FulfilmentStage,
      evidence: object(input.evidence ?? {}),
    };
  }
  if (input.action === 'exception') {
    const codes: ExceptionCode[] = [
      'OUT_OF_STOCK',
      'RX_CLARIFICATION',
      'PAYMENT_FAILED',
      'DELIVERY_FAILED',
      'RTS',
      'RETURNED',
      'SUPPORT_HOLD',
      'CANCELLED',
    ];
    if (
      !codes.includes(input.code as ExceptionCode) ||
      typeof input.reason !== 'string' ||
      !input.reason.trim() ||
      typeof input.recoverable !== 'boolean'
    )
      throw new BridgeError('invalid_exception', 400);
    return {
      action: 'exception',
      requestId,
      code: input.code as ExceptionCode,
      reason: input.reason.trim(),
      recoverable: input.recoverable,
    };
  }
  if (input.action === 'complete')
    return { action: 'complete', requestId, evidence: object(input.evidence ?? {}) };
  throw new BridgeError('invalid_transaction_action', 400);
}
export function parseCustomerQuoteAcceptance(value: unknown) {
  const input = object(value);
  if (
    !isUuid(input.bindingId) ||
    !isUuid(input.requestId) ||
    typeof input.reference !== 'string' ||
    !quoteReference.test(input.reference) ||
    !Number.isInteger(input.version) ||
    Number(input.version) < 1
  )
    throw new BridgeError('invalid_quote_acceptance', 400);
  return {
    bindingId: input.bindingId,
    requestId: input.requestId,
    reference: input.reference,
    version: Number(input.version),
  };
}
export function idempotencyEventId(key: string | null) {
  if (!key || !/^[A-Za-z0-9._:-]{1,150}$/.test(key))
    throw new BridgeError('idempotency_key_required', 400);
  const h = createHash('sha256').update(key).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}
export function transactionFingerprint(command: unknown, key?: string | null) {
  if (key === undefined) return digest(JSON.stringify(command));
  if (!key) throw new BridgeError('idempotency_key_required', 400);
  return createHash('sha256')
    .update(JSON.stringify(command))
    .update('\n')
    .update(key)
    .digest('hex');
}
