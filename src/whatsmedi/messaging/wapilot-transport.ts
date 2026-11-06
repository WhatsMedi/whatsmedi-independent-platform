import { createHash } from 'node:crypto';
import {
  isAccountAuthorization,
  type AccountAuthorization,
} from '../operations/account-authorization';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const sha256 = /^[a-f0-9]{64}$/;
const timestamp = /^\d{4}-\d\d-\d\dT.*(?:Z|[+-]\d\d:\d\d)$/;

export type WaPilotTransportState =
  | 'received'
  | 'outbound_ready'
  | 'retry_pending'
  | 'unavailable';

export interface VerifiedWaPilotInbound {
  channelIdentityId: string;
  wamid: string;
  correlationId: string;
  payloadSha256: string;
}

/** A future signed vendor verifier owns this boundary; raw payloads are never trusted. */
export interface WaPilotInboundVerifier {
  verify(raw: unknown): Promise<VerifiedWaPilotInbound | null>;
}

export interface WaPilotTransportRepository {
  apply(
    actor: AccountAuthorization,
    commandKey: string,
    operation: 'register_inbound' | 'queue_outbound' | 'schedule_retry' | 'mark_unavailable',
    payload: Record<string, unknown>
  ): Promise<WaPilotTransportResult>;
  read(actor: AccountAuthorization, channelIdentityId: string): Promise<WaPilotTransportSnapshot>;
}

export interface WaPilotTransportResult {
  messageId: string;
  correlationId: string;
  state: WaPilotTransportState;
  direction?: 'inbound' | 'outbound';
  retryCount?: number;
  replayed: boolean;
  deliveryClaimed?: false;
}

export interface WaPilotTransportMessage {
  id: string;
  direction: 'inbound' | 'outbound';
  correlationId: string;
  inboundWamid: string | null;
  inReplyToWamid: string | null;
  providerMessageId: string | null;
  state: WaPilotTransportState;
  retryCount: number;
  nextRetryAt: string | null;
  createdAt: string;
}

export interface WaPilotTransportSnapshot {
  health: {
    state: 'unverified' | 'unavailable' | 'degraded' | 'healthy';
    lastErrorCode: string | null;
    observedAt: string | null;
  };
  messages: WaPilotTransportMessage[];
}

export interface WaPilotDeliveryReceipt {
  receiptReference: string;
  providerMessageId?: string;
  wamid?: string;
  state: 'pending_verification' | 'accepted' | 'rejected';
}

export type WaPilotReceiptResult =
  | Readonly<{ accepted: false; reason: 'contract_unverified' }>;

export class WaPilotTransportError extends Error {
  constructor(message: string, readonly code: string) {
    super(message);
  }
}

function reject(message: string, code = '22023'): never {
  throw new WaPilotTransportError(message, code);
}

function requireActor(value: AccountAuthorization) {
  if (!isAccountAuthorization(value))
    reject('Application authorization required', '42501');
  return value;
}

function requireUuid(value: unknown, label: string) {
  if (typeof value !== 'string' || !uuid.test(value)) reject(`Malformed ${label}`);
  return value;
}

function requireKey(value: unknown) {
  if (typeof value !== 'string' || value.length < 8 || value.length > 200)
    reject('Malformed WaPilot transport idempotency key');
  return value;
}

function requireText(value: unknown, label: string, minimum: number, maximum: number) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length < minimum || value.trim().length > maximum)
    reject(`Malformed ${label}`);
  return value.trim();
}

function requireDigest(value: unknown, label: string) {
  if (typeof value !== 'string' || !sha256.test(value)) reject(`Canonical ${label} required`);
  return value;
}

function requireTimestamp(value: unknown, label: string) {
  if (typeof value !== 'string' || !timestamp.test(value) || !Number.isFinite(Date.parse(value)))
    reject(`Malformed ${label}`);
  return new Date(value).toISOString();
}

function opaqueReference(value: unknown, label: string) {
  const result = requireText(value, label, 8, 240);
  if (/^\+?\d+$/.test(result)) reject(`${label} must be a server-resolved opaque reference`);
  return result;
}

/**
 * Internal, no-send messaging boundary. Tenant and actor come exclusively
 * from AccountAuthorization. The verifier is the only future path by which a
 * raw vendor inbound payload becomes an envelope.
 */
export class WaPilotTransportService {
  constructor(
    private readonly repository: WaPilotTransportRepository,
    private readonly inboundVerifier: WaPilotInboundVerifier
  ) {}

  async recordVerifiedInbound(
    authorization: AccountAuthorization,
    commandKey: string,
    rawInbound: unknown
  ) {
    const actor = requireActor(authorization);
    const verified = await this.inboundVerifier.verify(rawInbound);
    if (verified === null) reject('Verified WaPilot inbound envelope required', '42501');
    return this.repository.apply(actor, requireKey(commandKey), 'register_inbound', {
      channelIdentityId: requireUuid(verified.channelIdentityId, 'channel identity'),
      wamid: requireText(verified.wamid, 'WAMID', 8, 512),
      correlationId: requireText(verified.correlationId, 'correlation identifier', 8, 160),
      payloadSha256: requireDigest(verified.payloadSha256, 'inbound payload SHA-256'),
    });
  }

  async prepareOutbound(
    authorization: AccountAuthorization,
    input: {
      commandKey: string;
      channelIdentityId: string;
      correlationId: string;
      recipientBindingReference: string;
      renderingReference: string;
      payloadSha256: string;
      inReplyToWamid?: string | null;
    }
  ) {
    const actor = requireActor(authorization);
    const reply = input.inReplyToWamid == null ? null : requireText(input.inReplyToWamid, 'reply WAMID', 8, 512);
    return this.repository.apply(actor, requireKey(input.commandKey), 'queue_outbound', {
      channelIdentityId: requireUuid(input.channelIdentityId, 'channel identity'),
      correlationId: requireText(input.correlationId, 'correlation identifier', 8, 160),
      recipientBindingReference: opaqueReference(input.recipientBindingReference, 'recipient binding reference'),
      renderingReference: opaqueReference(input.renderingReference, 'rendering reference'),
      payloadSha256: requireDigest(input.payloadSha256, 'outbound payload SHA-256'),
      inReplyToWamid: reply,
    });
  }

  async scheduleRetry(
    authorization: AccountAuthorization,
    input: { commandKey: string; channelIdentityId: string; messageId: string; nextRetryAt: string }
  ) {
    const actor = requireActor(authorization);
    const nextRetryAt = requireTimestamp(input.nextRetryAt, 'retry instant');
    if (Date.parse(nextRetryAt) <= Date.now()) reject('Future retry instant required');
    return this.repository.apply(actor, requireKey(input.commandKey), 'schedule_retry', {
      channelIdentityId: requireUuid(input.channelIdentityId, 'channel identity'),
      messageId: requireUuid(input.messageId, 'transport message identifier'),
      nextRetryAt,
    });
  }

  async markUnavailable(
    authorization: AccountAuthorization,
    input: { commandKey: string; channelIdentityId: string; messageId: string; errorCode: string }
  ) {
    const actor = requireActor(authorization);
    const errorCode = requireText(input.errorCode, 'transport error code', 3, 120);
    if (!/^[a-z][a-z0-9_.-]{2,119}$/.test(errorCode)) reject('Malformed transport error code');
    return this.repository.apply(actor, requireKey(input.commandKey), 'mark_unavailable', {
      channelIdentityId: requireUuid(input.channelIdentityId, 'channel identity'),
      messageId: requireUuid(input.messageId, 'transport message identifier'),
      errorCode,
    });
  }

  async snapshot(authorization: AccountAuthorization, channelIdentityId: string) {
    return this.repository.read(requireActor(authorization), requireUuid(channelIdentityId, 'channel identity'));
  }

  /** No receipt can be accepted until a vendor-signed verifier is separately wired. */
  async recordDeliveryReceipt(receipt: WaPilotDeliveryReceipt): Promise<WaPilotReceiptResult> {
    void receipt;
    return { accepted: false, reason: 'contract_unverified' };
  }
}

/** Useful to callers that build an opaque payload digest without retaining content. */
export function waPilotPayloadSha256(value: string) {
  return createHash('sha256').update(value).digest('hex');
}
