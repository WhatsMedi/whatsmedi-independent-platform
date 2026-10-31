import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';

import {
  normalizeWebsiteMobile,
  parseWhatsMediEvent,
  verifyWhatsMediSignature,
} from './whatsmedi';

describe('WhatsMedi integration security', () => {
  it('accepts a fresh valid HMAC and rejects stale or changed bodies', () => {
    const secret = 'integration-test-secret';
    const timestamp = '1791455000000';
    const rawBody = JSON.stringify({
      eventId: 'WME-1',
      type: 'whatsmedi.request.created',
      source: 'whatsmedi-pharmacy',
      schemaVersion: 1,
      createdAt: '2026-10-08T10:00:00.000Z',
      entity: { type: 'request', id: 'WMR-1' },
      payload: {},
    });
    const signature =
      'sha256=' +
      createHmac('sha256', secret)
        .update(`${timestamp}.${rawBody}`)
        .digest('hex');

    expect(
      verifyWhatsMediSignature({
        rawBody,
        timestamp,
        signature,
        secret,
        nowMs: Number(timestamp) + 30_000,
      })
    ).toBe(true);

    expect(
      verifyWhatsMediSignature({
        rawBody: rawBody + ' ',
        timestamp,
        signature,
        secret,
        nowMs: Number(timestamp) + 30_000,
      })
    ).toBe(false);

    expect(
      verifyWhatsMediSignature({
        rawBody,
        timestamp,
        signature,
        secret,
        nowMs: Number(timestamp) + 301_000,
      })
    ).toBe(false);
  });

  it('normalizes India-pilot website mobiles to E.164', () => {
    expect(normalizeWebsiteMobile('9876543210')).toBe('+919876543210');
    expect(normalizeWebsiteMobile('91 98765 43210')).toBe('+919876543210');
    expect(normalizeWebsiteMobile('+919876543210')).toBe('+919876543210');
    expect(normalizeWebsiteMobile('123')).toBeNull();
  });

  it('rejects unsupported event types', () => {
    expect(() =>
      parseWhatsMediEvent(
        JSON.stringify({
          eventId: 'WME-1',
          type: 'whatsmedi.unknown',
          source: 'whatsmedi-pharmacy',
          schemaVersion: 1,
          createdAt: new Date().toISOString(),
          entity: { type: 'request', id: 'WMR-1' },
          payload: {},
        })
      )
    ).toThrow('unsupported_event');
  });
});
