import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  __resetRateLimitForTests,
  checkRateLimit,
  createDistributedRateLimiter,
  rateLimitResponse,
  type RateLimitOptions,
} from './rate-limit';

const OPTS = { limit: 3, windowMs: 60_000 };

function sharedRedis() {
  const entries = new Map<string, { count: number; expiresAt: number }>();
  const client = {
    async eval(script: string, { keys, arguments: args }: { keys: string[]; arguments: string[] }) {
      expect(script).toContain("redis.call('INCR'");
      expect(script).toContain("redis.call('PEXPIRE'");
      const now = Date.now();
      const key = keys[0];
      const windowMs = Number(args[0]);
      let entry = entries.get(key);
      if (!entry || entry.expiresAt <= now) {
        entry = { count: 0, expiresAt: now + windowMs };
        entries.set(key, entry);
      }
      entry.count += 1;
      return [entry.count, Math.max(0, entry.expiresAt - now)];
    },
  };
  return client;
}

describe('distributed rate limiter', () => {
  afterEach(() => {
    __resetRateLimitForTests();
    vi.useRealTimers();
  });

  it('permits exactly the budget and returns standard rate-limit headers', async () => {
    const check = createDistributedRateLimiter(sharedRedis());
    expect(await check('user:1', OPTS)).toMatchObject({ success: true, remaining: 2, limit: 3 });
    await check('user:1', OPTS);
    await check('user:1', OPTS);
    const over = await check('user:1', OPTS);
    expect(over).toMatchObject({ success: false, remaining: 0 });
    const response = rateLimitResponse(over);
    expect(response.status).toBe(429);
    expect(response.headers.get('X-RateLimit-Remaining')).toBe('0');
  });

  it('shares one atomic counter across independent application instances under concurrency', async () => {
    const redis = sharedRedis();
    const instanceA = createDistributedRateLimiter(redis);
    const instanceB = createDistributedRateLimiter(redis);
    const results = await Promise.all(
      Array.from({ length: 100 }, (_, index) =>
        (index % 2 ? instanceA : instanceB)('tenant:user:burst', { limit: 17, windowMs: 10_000 }),
      ),
    );
    expect(results.filter((result) => result.success)).toHaveLength(17);
    expect(results.filter((result) => !result.success)).toHaveLength(83);
  });

  it('starts a new window after the Redis TTL expires', async () => {
    vi.useFakeTimers();
    const t0 = new Date('2026-05-01T00:00:00Z').getTime();
    vi.setSystemTime(t0);
    const check = createDistributedRateLimiter(sharedRedis());
    const opts: RateLimitOptions = { limit: 1, windowMs: 5_000 };
    expect((await check('user:1', opts)).success).toBe(true);
    expect((await check('user:1', opts)).success).toBe(false);
    vi.setSystemTime(t0 + 5_001);
    expect((await check('user:1', opts)).success).toBe(true);
  });

  it('fails closed when the shared backend operation fails', async () => {
    const check = createDistributedRateLimiter({ eval: async () => { throw new Error('unavailable'); } });
    await expect(check('user:1', OPTS)).rejects.toThrow('unavailable');
  });

  it('rejects invalid rate-limit arguments before calling the backend', async () => {
    const evalMock = vi.fn();
    const check = createDistributedRateLimiter({ eval: evalMock });
    await expect(check('user:1', { limit: 0, windowMs: 1 })).rejects.toThrow(/invalid rate-limit/i);
    expect(evalMock).not.toHaveBeenCalled();
  });

  it('keeps the existing presets and checkRateLimit API available', async () => {
    const { RATE_LIMITS } = await import('./rate-limit');
    expect(RATE_LIMITS.send.windowMs).toBe(60_000);
    expect(RATE_LIMITS.broadcast.limit).toBeGreaterThanOrEqual(45);
    __resetRateLimitForTests();
    expect((await checkRateLimit('user:1', OPTS)).success).toBe(true);
  });
});
