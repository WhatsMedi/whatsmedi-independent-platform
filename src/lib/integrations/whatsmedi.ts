import { createHmac, timingSafeEqual } from 'node:crypto';

export const WHATSMEDI_EVENT_TYPES = new Set([
  'whatsmedi.request.created',
  'whatsmedi.quote.ready',
  'whatsmedi.order.created',
  'whatsmedi.order.status_changed',
  'whatsmedi.order.verified',
]);

export interface WhatsMediEvent {
  eventId: string;
  type: string;
  source: string;
  schemaVersion: number;
  createdAt: string;
  entity: { type: string; id: string };
  payload: Record<string, unknown>;
}

export function verifyWhatsMediSignature(args: {
  rawBody: string;
  timestamp: string;
  signature: string;
  secret: string;
  nowMs?: number;
  replayWindowSeconds?: number;
}): boolean {
  const {
    rawBody,
    timestamp,
    signature,
    secret,
    nowMs = Date.now(),
    replayWindowSeconds = 300,
  } = args;

  if (!secret || !timestamp || !signature.startsWith('sha256=')) return false;

  const ts = Number(timestamp);
  if (!Number.isFinite(ts)) return false;
  if (Math.abs(nowMs - ts) > replayWindowSeconds * 1000) return false;

  const expected = createHmac('sha256', secret)
    .update(`${timestamp}.${rawBody}`)
    .digest('hex');
  const actual = signature.slice('sha256='.length);

  if (!/^[a-f0-9]{64}$/i.test(actual)) return false;

  const a = Buffer.from(actual, 'hex');
  const b = Buffer.from(expected, 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
}

export function parseWhatsMediEvent(rawBody: string): WhatsMediEvent {
  const parsed = JSON.parse(rawBody) as Partial<WhatsMediEvent>;
  if (
    !parsed ||
    typeof parsed !== 'object' ||
    typeof parsed.eventId !== 'string' ||
    typeof parsed.type !== 'string' ||
    typeof parsed.source !== 'string' ||
    typeof parsed.createdAt !== 'string' ||
    !parsed.entity ||
    typeof parsed.entity.type !== 'string' ||
    typeof parsed.entity.id !== 'string' ||
    !parsed.payload ||
    typeof parsed.payload !== 'object' ||
    Array.isArray(parsed.payload)
  ) {
    throw new Error('invalid_event');
  }

  if (!WHATSMEDI_EVENT_TYPES.has(parsed.type)) {
    throw new Error('unsupported_event');
  }

  return {
    eventId: parsed.eventId.slice(0, 80),
    type: parsed.type,
    source: parsed.source.slice(0, 80),
    schemaVersion:
      typeof parsed.schemaVersion === 'number' ? parsed.schemaVersion : 1,
    createdAt: parsed.createdAt,
    entity: {
      type: parsed.entity.type.slice(0, 40),
      id: parsed.entity.id.slice(0, 100),
    },
    payload: parsed.payload as Record<string, unknown>,
  };
}

export function normalizeWebsiteMobile(
  input: unknown,
  defaultCountryCode = '91'
): string | null {
  const raw = typeof input === 'string' ? input.trim() : '';
  if (!raw) return null;

  const digits = raw.replace(/\D/g, '');
  if (raw.startsWith('+') && digits.length >= 10 && digits.length <= 15) {
    return `+${digits}`;
  }
  if (digits.length === 10) {
    return `+${defaultCountryCode.replace(/\D/g, '')}${digits}`;
  }
  if (
    defaultCountryCode &&
    digits.startsWith(defaultCountryCode.replace(/\D/g, '')) &&
    digits.length >= 11 &&
    digits.length <= 15
  ) {
    return `+${digits}`;
  }
  return null;
}

export function textValue(value: unknown, max = 240): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

export function numberValue(value: unknown): number | null {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export function objectValue(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

export function arrayValue(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}
