import { describe, expect, it, vi } from 'vitest';
import {
  issueGrant,
  verifyGrant,
  readBounded,
  requireSameOrigin,
} from './authority';
const p = {
  accountId: 'a',
  customerId: 'c',
  personId: 'person',
  sessionHash: 'session',
};
const key = 'synthetic-fixture-key-at-least-32-characters';
describe('Server-issued customer/session upload authority', () => {
  it('uses configured trusted origin behind an internal Next URL while rejecting cross-origin requests', () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'http://127.0.0.1:3190');
    try {
      expect(() =>
        requireSameOrigin(
          new Request('http://localhost:3190/api', {
            headers: { origin: 'http://127.0.0.1:3190' },
          })
        )
      ).not.toThrow();
      expect(() =>
        requireSameOrigin(
          new Request('http://localhost:3190/api', {
            headers: {
              origin: 'https://foreign.invalid',
              'x-forwarded-host': 'foreign.invalid',
            },
          })
        )
      ).toThrow();
    } finally {
      vi.unstubAllEnvs();
    }
  });
  it('binds server-generated request and nonce to all trusted identity dimensions', () => {
    const { token, grant } = issueGrant(p, 'binding', key);
    expect(verifyGrant(token, p, 'binding', key)).toEqual(grant);
    for (const field of [
      'accountId',
      'customerId',
      'personId',
      'sessionHash',
    ] as const)
      expect(() =>
        verifyGrant(token, { ...p, [field]: 'foreign' }, 'binding', key)
      ).toThrow();
    expect(() => verifyGrant(token, p, 'foreign', key)).toThrow();
  });
  it('rejects forged, weak, expired, overlong and malformed grants', () => {
    const { token } = issueGrant(p, 'binding', key, 1000);
    for (const value of [token + 'x', 'x.y', 'a', 'x'.repeat(5000)])
      expect(() => verifyGrant(value, p, 'binding', key, 1000)).toThrow();
    expect(() => verifyGrant(token, p, 'binding', key, 601001)).toThrow();
    expect(() => issueGrant(p, 'binding', 'weak')).toThrow();
  });
  it('bounds streamed bodies without trusting content length', async () => {
    const r = new Request('http://localhost', {
      method: 'POST',
      body: 'abcdef',
    });
    await expect(readBounded(r, 5)).rejects.toThrow('body_too_large');
  });
  it('requires same-origin mutations, not arbitrary CORS or client identifiers', () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'http://localhost');
    try {
      expect(() =>
        requireSameOrigin(
          new Request('http://localhost', {
            headers: { origin: 'https://foreign.invalid' },
          })
        )
      ).toThrow();
      expect(() =>
        requireSameOrigin(
          new Request('http://localhost', {
            headers: { origin: 'http://localhost' },
          })
        )
      ).not.toThrow();
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
