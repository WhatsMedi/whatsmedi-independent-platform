import { afterEach, describe, expect, it, vi } from 'vitest';

const rateLimitHealth = vi.hoisted(() => vi.fn());

vi.mock('@/lib/rate-limit', () => ({
  checkRateLimitBackendHealth: rateLimitHealth,
}));

import { GET } from './route';

describe('GET /api/health', () => {
  const fetchMock = vi.fn();

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('reports core readiness while Meta remains disabled without an app secret', async () => {
    vi.stubEnv('META_APP_SECRET', '');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://project.example.supabase.co');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'server-only-test-key');
    rateLimitHealth.mockResolvedValue(true);
    fetchMock.mockResolvedValue(new Response('[]', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const response = await GET();

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      status: 'ok',
      integrations: { meta: 'disabled', database: 'ok', redis: 'ok' },
    });
    expect(fetchMock).toHaveBeenCalledWith(
      'https://project.example.supabase.co/rest/v1/accounts?select=id&limit=0',
      expect.objectContaining({
        headers: {
          apikey: 'server-only-test-key',
          Authorization: 'Bearer server-only-test-key',
        },
        cache: 'no-store',
      }),
    );
  });

  it('fails readiness if the database query fails', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://project.example.supabase.co');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'server-only-test-key');
    rateLimitHealth.mockResolvedValue(true);
    fetchMock.mockResolvedValue(new Response(null, { status: 503 }));
    vi.stubGlobal('fetch', fetchMock);

    const response = await GET();

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toMatchObject({
      status: 'unavailable',
      integrations: { database: 'unavailable', redis: 'ok' },
    });
  });
});
