import { BridgeError, digest, isUuid } from './authority';

export type ProviderTransactionAction =
  | { action: 'quote'; requestId: string; quote: QuoteInput }
  | { action: 'fulfilment'; requestId: string }
  | { action: 'exception'; requestId: string };

export type QuoteInput = {
  reference: string;
  version: number;
  currency: 'INR';
  totalMinor: number;
  expiresAt: string;
};

const quoteReference = /^[A-Z0-9][A-Z0-9-]{3,79}$/;

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new BridgeError('invalid_transaction_action', 400);
  return value as Record<string, unknown>;
}

function requestId(value: unknown) {
  if (!isUuid(value)) throw new BridgeError('request_required', 400);
  return value;
}

function quote(value: unknown): QuoteInput {
  const input = object(value);
  const expiresAt = typeof input.expiresAt === 'string' ? input.expiresAt : '';
  const expiry = Date.parse(expiresAt);
  if (
    typeof input.reference !== 'string' ||
    !quoteReference.test(input.reference) ||
    !Number.isInteger(input.version) ||
    (input.version as number) < 1 ||
    input.currency !== 'INR' ||
    !Number.isSafeInteger(input.totalMinor) ||
    (input.totalMinor as number) < 0 ||
    !Number.isFinite(expiry)
  )
    throw new BridgeError('invalid_quote', 400);
  return {
    reference: input.reference,
    version: input.version as number,
    currency: 'INR',
    totalMinor: input.totalMinor as number,
    expiresAt,
  };
}

export function parseProviderTransactionAction(value: unknown): ProviderTransactionAction {
  const input = object(value);
  if (input.action === 'quote')
    return { action: 'quote', requestId: requestId(input.requestId), quote: quote(input.quote) };
  if (input.action === 'fulfilment' || input.action === 'exception')
    return { action: input.action, requestId: requestId(input.requestId) };
  throw new BridgeError('unsupported_transaction_action', 400);
}

export function parseCustomerQuoteAcceptance(value: unknown) {
  const input = object(value);
  if (
    !isUuid(input.bindingId) ||
    !isUuid(input.requestId) ||
    typeof input.reference !== 'string' ||
    !quoteReference.test(input.reference) ||
    !Number.isInteger(input.version) ||
    (input.version as number) < 1
  )
    throw new BridgeError('invalid_quote_acceptance', 400);
  return {
    bindingId: input.bindingId,
    requestId: input.requestId,
    reference: input.reference,
    version: input.version as number,
  };
}

export function idempotencyEventId(value: string | null) {
  if (!value || !/^[A-Za-z0-9._:-]{1,80}$/.test(value))
    throw new BridgeError('idempotency_key_required', 400);
  return value;
}

export function transactionFingerprint(value: unknown) {
  return digest(JSON.stringify(value));
}
