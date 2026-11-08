import { beforeEach, expect, it, vi } from 'vitest';
const mock = vi.hoisted(() => ({ operator: vi.fn(), read: vi.fn() }));
vi.mock('@/whatsmedi/operations/auth', async importOriginal => ({ ...(await importOriginal<typeof import('@/whatsmedi/operations/auth')>()), requireOperator: mock.operator }));
vi.mock('@/whatsmedi/health-os/operational-health-map', () => ({ readOperationalHealthMap: mock.read }));
import { GET } from './route';
import { UnauthorizedError } from '@/lib/auth/account';

beforeEach(() => { vi.clearAllMocks(); mock.operator.mockResolvedValue({ db: {}, authorization: { accountId: 'current' } }); mock.read.mockResolvedValue({ privacyMode: 'account_aggregate_only', supply: [] }); });
it('requires a session and never returns map data to anonymous callers', async () => {
  mock.operator.mockRejectedValue(new UnauthorizedError('Sign in required'));
  const response = await GET(new Request('https://example.test/api/provider/health-map'));
  expect(response.status).toBe(401);
  expect(mock.read).not.toHaveBeenCalled();
  expect(response.headers.get('cache-control')).toContain('no-store');
});
it('rejects caller-selected account, geography and arbitrary filters', async () => {
  const response = await GET(new Request('https://example.test/api/provider/health-map?accountId=foreign'));
  expect(response.status).toBe(400);
  expect(mock.read).not.toHaveBeenCalled();
});
it('rejects bearer keys at this browser-only map boundary', async () => {
  const response = await GET(new Request('https://example.test/api/provider/health-map', { headers: { authorization: 'Bearer fake' } }));
  expect(response.status).toBe(403);
  expect(mock.operator).not.toHaveBeenCalled();
});
it('returns a non-cacheable current-account projection', async () => {
  const response = await GET(new Request('https://example.test/api/provider/health-map'));
  expect(response.status).toBe(200);
  expect(mock.read).toHaveBeenCalledWith({}, { accountId: 'current' });
  expect(response.headers.get('cache-control')).toContain('no-store');
  expect(response.headers.get('x-robots-tag')).toContain('noindex');
});
