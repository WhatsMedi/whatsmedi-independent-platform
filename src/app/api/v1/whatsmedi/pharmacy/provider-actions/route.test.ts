import { describe, expect, it } from 'vitest';
import { POST } from './route';

describe('provider transaction actions route', () => {
  it('fails closed for a cross-origin write before any operator or storage call', async () => {
    const response = await POST(
      new Request('http://localhost:3111/api/v1/whatsmedi/pharmacy/provider-actions', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{}',
      })
    );

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ ok: false, error: 'origin_denied' });
    expect(response.headers.get('cache-control')).toBe('no-store');
  });
});
