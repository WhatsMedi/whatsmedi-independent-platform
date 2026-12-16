import { describe, expect, it } from 'vitest';
import { BridgeError } from './authority';
import {
  idempotencyEventId,
  parseCustomerQuoteAcceptance,
  parseProviderTransactionAction,
} from './transaction-actions';

const requestId = '8d2f27c0-8e52-4f0f-a2c3-6f0f7b6b4ed2';
const bindingId = 'c4c1b3e2-f7b0-4ff7-91f6-e7d3e1af813c';

describe('pharmacy transaction action validation', () => {
  it('accepts only a bounded, versioned INR quote or safe provider states', () => {
    expect(parseProviderTransactionAction({
      action: 'quote', requestId, quote: { reference: 'QUOTE-20261016', version: 1, currency: 'INR', totalMinor: 12345, expiresAt: '2026-10-17T00:00:00.000Z' },
    })).toMatchObject({ action: 'quote', requestId });
    expect(parseProviderTransactionAction({ action: 'fulfilment', requestId })).toEqual({ action: 'fulfilment', requestId });
    expect(parseProviderTransactionAction({ action: 'exception', requestId })).toEqual({ action: 'exception', requestId });
  });

  it('fails closed for payment/completion claims, invalid money and malformed identifiers', () => {
    for (const value of [
      { action: 'completed', requestId },
      { action: 'quote', requestId, quote: { reference: 'bad', version: 0, currency: 'USD', totalMinor: -1, expiresAt: 'x' } },
      { action: 'quote', requestId: 'not-a-uuid', quote: {} },
    ]) expect(() => parseProviderTransactionAction(value)).toThrow(BridgeError);
  });

  it('requires a current quote reference and a transport-safe idempotency event id for customer acceptance', () => {
    expect(parseCustomerQuoteAcceptance({ bindingId, requestId, reference: 'QUOTE-20261016', version: 1 })).toMatchObject({ bindingId, requestId, version: 1 });
    expect(() => parseCustomerQuoteAcceptance({ bindingId, requestId, reference: 'bad', version: 1 })).toThrow(BridgeError);
    expect(idempotencyEventId('acceptance:fixture-1')).toBe('acceptance:fixture-1');
    expect(() => idempotencyEventId('bad key with spaces')).toThrow(BridgeError);
  });
});
