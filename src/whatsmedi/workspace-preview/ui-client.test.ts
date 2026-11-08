import { afterEach, describe, expect, it, vi } from 'vitest';
import { isConversation, workspaceRequest, workspaceError } from './ui-client';

afterEach(() => vi.unstubAllGlobals());
describe('workspace UI boundary', () => {
  it('rejects malformed history and unsupported message roles', () => {
    expect(isConversation({ id: 'x', title: 'x', messages: [], updatedAt: 'x' })).toBe(true);
    expect(isConversation({ id: 'x', title: 'x', messages: [{ role: 'system' }], updatedAt: 'x' })).toBe(false);
    expect(isConversation({ messages: [] })).toBe(false);
  });
  it('preserves the CSRF and idempotency contracts on explicit user retries', async () => {
    const request = vi.fn().mockImplementation(async () => new Response(JSON.stringify({ conversation: {} }), { status: 200 }));
    vi.stubGlobal('fetch', request);
    const body = { action: 'send', idempotencyKey: 'same-key', message: 'fictional test' };
    await workspaceRequest(body, 'csrf'); await workspaceRequest(body, 'csrf');
    for (const [, options] of request.mock.calls) {
      expect(options.headers['x-whatsmedi-csrf']).toBe('csrf');
      expect(JSON.parse(options.body).idempotencyKey).toBe('same-key');
      expect(options.credentials).toBe('same-origin');
      expect(options.cache).toBe('no-store');
    }
  });
  it('does not expose raw server errors or accept a non-JSON success response', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('private database detail', { status: 503 })));
    await expect(workspaceRequest({ action: 'session' })).rejects.toThrow('temporarily unavailable');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('<html>login</html>', { status: 200 })));
    await expect(workspaceRequest({ action: 'session' })).rejects.toThrow('unexpected response');
  });
  it('distinguishes expired, denied, disabled and rate-limited access', () => {
    expect(workspaceError(401)).toContain('expired');
    expect(workspaceError(403)).toContain('not authorised');
    expect(workspaceError(404)).toContain('not available');
    expect(workspaceError(429)).toContain('wait');
  });
  it('does not retry automatically or grant consent on connection failure', async () => {
    const request = vi.fn().mockRejectedValue(new Error('network unavailable'));
    vi.stubGlobal('fetch', request);
    await expect(workspaceRequest({ action: 'session' })).rejects.toThrow();
    expect(request).toHaveBeenCalledTimes(1);
    expect(JSON.parse(request.mock.calls[0][1].body)).not.toHaveProperty('consent');
  });
});
