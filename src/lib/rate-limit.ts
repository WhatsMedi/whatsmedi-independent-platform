import { createHash } from 'node:crypto';
import { createClient, type RedisClientType } from 'redis';
import { NextResponse } from 'next/server';
import { validateProductionEnvironment } from './runtime-config';

export interface RateLimitOptions {
  /** Max requests allowed in `windowMs`. */
  limit: number;
  /** Window size, milliseconds. */
  windowMs: number;
}

export interface RateLimitResult {
  success: boolean;
  /** Requests still allowed in the current window. */
  remaining: number;
  /** Unix ms when the bucket refills. */
  reset: number;
  limit: number;
}

interface RedisRateLimitClient {
  eval(script: string, options: { keys: string[]; arguments: string[] }): Promise<unknown>;
}

const WINDOW_SCRIPT = `
local count = redis.call('INCR', KEYS[1])
if count == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
local ttl = redis.call('PTTL', KEYS[1])
if ttl < 0 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
  ttl = tonumber(ARGV[1])
end
return { count, ttl }
`;

let redisClient: RedisClientType | undefined;
let connecting: Promise<RedisClientType> | undefined;
const testCounters = new Map<string, { count: number; expiresAt: number }>();

const testRedisClient: RedisRateLimitClient = {
  async eval(_script, { keys, arguments: args }) {
    const key = keys[0];
    const windowMs = Number(args[0]);
    const now = Date.now();
    let entry = testCounters.get(key);
    if (!entry || entry.expiresAt <= now) {
      entry = { count: 0, expiresAt: now + windowMs };
      testCounters.set(key, entry);
    }
    entry.count += 1;
    return [entry.count, Math.max(0, entry.expiresAt - now)];
  },
};

function getRedisClient(): Promise<RedisClientType> {
  if (process.env.NODE_ENV === 'production') {
    validateProductionEnvironment();
  } else if (!process.env.REDIS_URL) {
    throw new Error('REDIS_URL is required for rate limiting');
  }
  if (!redisClient) {
    redisClient = createClient({
      url: process.env.REDIS_URL,
      socket: {
        connectTimeout: 5_000,
        reconnectStrategy: (retries) =>
          retries < 2 ? Math.min(500 * (retries + 1), 1_000) : false,
      },
    });
    // Do not log client errors; connection errors can contain deployment details.
    redisClient.on('error', () => undefined);
    redisClient.on('end', () => {
      connecting = undefined;
    });
  }
  if (redisClient.isReady) return Promise.resolve(redisClient);
  if (!connecting) {
    connecting = redisClient.connect().then(
      () => {
        connecting = undefined;
        return redisClient!;
      },
      (error) => {
        connecting = undefined;
        throw error;
      },
    );
  }
  return connecting;
}

export function createDistributedRateLimiter(
  client: RedisRateLimitClient,
  now: () => number = Date.now,
) {
  return async function check(
    key: string,
    { limit, windowMs }: RateLimitOptions,
  ): Promise<RateLimitResult> {
    if (!key || !Number.isSafeInteger(limit) || limit < 1 ||
        !Number.isSafeInteger(windowMs) || windowMs < 1) {
      throw new Error('Invalid rate-limit arguments');
    }
    const keyHash = createHash('sha256').update(key).digest('hex');
    const response = await client.eval(WINDOW_SCRIPT, {
      keys: [`whatsmedi:rate:v1:${keyHash}`],
      arguments: [String(windowMs)],
    });
    if (!Array.isArray(response) || response.length !== 2) {
      throw new Error('Rate-limit backend returned an invalid response');
    }
    const count = Number(response[0]);
    const ttl = Number(response[1]);
    if (!Number.isSafeInteger(count) || !Number.isFinite(ttl) || ttl < 0) {
      throw new Error('Rate-limit backend returned invalid counters');
    }
    return {
      success: count <= limit,
      remaining: Math.max(0, limit - count),
      reset: now() + ttl,
      limit,
    };
  };
}

export async function checkRateLimit(
  key: string,
  options: RateLimitOptions,
): Promise<RateLimitResult> {
  if (process.env.NODE_ENV === 'test') {
    return createDistributedRateLimiter(testRedisClient)(key, options);
  }
  // Failure intentionally propagates: protected operations fail closed
  // instead of bypassing limits when Redis is unavailable.
  return await createDistributedRateLimiter(await getRedisClient())(key, options);
}

export async function checkRateLimitBackendHealth(): Promise<boolean> {
  try {
    const client = await getRedisClient();
    return (await client.ping()) === 'PONG';
  } catch {
    return false;
  }
}

/**
 * Standard 429 response with the headers clients expect (RFC 6585 +
 * draft-ietf-httpapi-ratelimit-headers). Callers just `return` this.
 */
export function rateLimitResponse(result: RateLimitResult): NextResponse {
  const retryAfterSec = Math.max(1, Math.ceil((result.reset - Date.now()) / 1000));
  return NextResponse.json(
    {
      error: 'Rate limit exceeded',
      retry_after_seconds: retryAfterSec,
    },
    {
      status: 429,
      headers: {
        'Retry-After': String(retryAfterSec),
        'X-RateLimit-Limit': String(result.limit),
        'X-RateLimit-Remaining': String(result.remaining),
        'X-RateLimit-Reset': String(Math.ceil(result.reset / 1000)),
      },
    },
  );
}

/** Preconfigured budgets, tweak here not at call sites. */
export const RATE_LIMITS = {
  /** Individual message send. 60/min per user = one per second
   *  sustained, comfortable for a live human typing. */
  send: { limit: 60, windowMs: 60_000 },
  /** Broadcast dispatch. NOT one call per campaign: the wizard fans a
   *  campaign out over `/api/whatsapp/broadcast` in batches of 10
   *  recipients, roughly one call every 1–2 s, so a 1 000-recipient
   *  send is ~100 calls over several minutes. This bucket was 5/min on
   *  the assumption of one call per campaign, which meant everything
   *  past the first ~50 recipients came back 429 and was recorded as a
   *  failed recipient (issue #472). 60/min per user carries the wizard's
   *  pacing with headroom while still bounding a script in a loop;
   *  Meta's own per-number limits remain the real throughput ceiling. */
  broadcast: { limit: 60, windowMs: 60_000 },
  /** Reaction add/swap/remove. More permissive than send — users
   *  fidget with reactions and a single "swap" is actually two calls
   *  (remove + add) under the hood. */
  react: { limit: 120, windowMs: 60_000 },
  /** Invitation peek (public, per-IP). 30/min lets a forwarded link
   *  retry a handful of times under flaky connectivity without
   *  enabling brute-force token enumeration. With 256-bit tokens the
   *  enumeration risk is theoretical; this is belt-and-braces. */
  invitationPeek: { limit: 30, windowMs: 60_000 },
  /** Invitation redeem (authed, per-IP+user). Tighter than peek —
   *  successful redemption mutates two profiles and an invite row, so
   *  the abuse surface is "spam join attempts." */
  invitationRedeem: { limit: 10, windowMs: 60_000 },
  /** Admin-only account / member-management actions: create/revoke
   *  invitation, rename account, change member role, remove member,
   *  transfer ownership. 30/min per user is comfortably above any
   *  realistic legitimate use (the Members tab is a clicks-only UI)
   *  while still bounding accidental abuse from a script run in a
   *  loop or a compromised admin session spamming role flips. */
  adminAction: { limit: 30, windowMs: 60_000 },
  /** Public REST API (`/api/v1/*`), keyed per API key. 120/min ≈ 2
   *  req/s sustained — comfortable for a polling integration or an
   *  automation firing on inbound events, while bounding a runaway
   *  script. Like every bucket here it's per-process; a multi-
   *  instance deploy needs the Redis swap described at the top of
   *  this file (the per-key call sites don't change). */
  publicApi: { limit: 120, windowMs: 60_000 },
  /** AI draft-reply generation, per user. 20/min is generous for an
   *  agent clicking "Draft with AI" while working a thread, and bounds
   *  spend on the account's own LLM key against an accidental
   *  hold-down / script. */
  aiDraft: { limit: 20, windowMs: 60_000 },
  /** AI draft-reply generation, per account. Caps the WHOLE team's
   *  draws on the one shared BYO provider key — without this, N agents
   *  each under their per-user limit could still stampede the account's
   *  key past the provider's own rate limit. 60/min ≈ three busy agents
   *  drafting flat-out. */
  aiDraftAccount: { limit: 60, windowMs: 60_000 },
  /** AI auto-reply generation, per account. The per-conversation cap
   *  (`auto_reply_max_per_conversation`) bounds one thread; this bounds
   *  the whole account across threads, so a burst of inbound from many
   *  customers at once can't run the BYO key past the provider's limit
   *  or the owner's budget. 30/min is generous for organic inbound while
   *  capping a stampede; excess inbounds simply don't get an auto-reply
   *  (they still land in the inbox for a human). */
  aiAutoReplyAccount: { limit: 30, windowMs: 60_000 },
} as const;

/** Test-only helper. Clears the in-memory state so unit tests don't
 *  leak buckets across files. Not wired up in production code. */
export function __resetRateLimitForTests() {
  redisClient?.destroy();
  redisClient = undefined;
  connecting = undefined;
  testCounters.clear();
}
