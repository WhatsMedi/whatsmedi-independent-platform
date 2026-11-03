import { createHash } from 'node:crypto';
import { NextResponse } from 'next/server';
import { checkRateLimit, rateLimitResponse } from '@/lib/rate-limit';
import { parseEarlyAccessInput, EarlyAccessValidationError, validIdempotencyKey } from '@/whatsmedi/early-access/contract';
import { EarlyAccessConflictError, MemoryEarlyAccessStore, registerEarlyAccess, type EarlyAccessStore } from '@/whatsmedi/early-access/service';
import { configuredSupabaseEarlyAccessStore } from '@/whatsmedi/early-access/supabase-store';

const env = (name: string) => process.env[name];
const enabled = () => env('EARLY_ACCESS_COLLECTION_ENABLED') === 'true';
const testStore = new MemoryEarlyAccessStore();
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export interface EarlyAccessRuntimeConfig {
  enabled: boolean;
  tenantId?: string;
  noticeVersion?: string;
  allowedOrigins: readonly string[];
  production: boolean;
}
function configuredOrigins() {
  return (env('EARLY_ACCESS_ALLOWED_ORIGINS') ?? '')
    .split(',')
    .map(origin => origin.trim())
    .filter(origin => {
      try { return new URL(origin).origin === origin; } catch { return false; }
    });
}
export function runtimeConfig(): EarlyAccessRuntimeConfig {
  // Vercel Preview runs with NODE_ENV=production. Keep public production
  // collection blocked, while allowing an explicitly configured Preview to
  // use the same server-only persistence and abuse controls.
  const vercelEnvironment = env('VERCEL_ENV');
  const production = vercelEnvironment === 'production' || (env('NODE_ENV') === 'production' && vercelEnvironment !== 'preview');
  return { enabled: enabled(), tenantId: env('EARLY_ACCESS_COLLECTION_TENANT_ID'), noticeVersion: env('EARLY_ACCESS_PRIVACY_NOTICE_VERSION'), allowedOrigins: configuredOrigins(), production };
}
function originAllowed(request: Request, config: EarlyAccessRuntimeConfig) { const origin = request.headers.get('origin'); return !!origin && config.allowedOrigins.includes(origin); }
function clientAddress(request: Request) { return request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'; }

export function createEarlyAccessPost(
  configForRequest: (request: Request) => EarlyAccessRuntimeConfig = runtimeConfig,
  suppliedStore?: EarlyAccessStore | null,
) {
  const store = suppliedStore === undefined ? configuredSupabaseEarlyAccessStore() : suppliedStore;
  return async function post(request: Request) {
    const config = configForRequest(request);
    if (!config.enabled) return NextResponse.json({ error: 'Early Access registration is not enabled.' }, { status: 503 });
    if (!originAllowed(request, config)) return NextResponse.json({ error: 'Request origin is not allowed.' }, { status: 403 });
    const { tenantId, noticeVersion } = config;
    if (!tenantId || !uuid.test(tenantId) || !noticeVersion || config.production || !store) return NextResponse.json({ error: 'Early Access registration is unavailable.' }, { status: 503 });
    const idempotencyKey = request.headers.get('idempotency-key');
    if (!validIdempotencyKey(idempotencyKey)) return NextResponse.json({ error: 'A valid Idempotency-Key is required.' }, { status: 400 });
    try {
      const rate = await checkRateLimit(`early-access:${clientAddress(request)}`, { limit: 10, windowMs: 60_000 });
      if (!rate.success) return rateLimitResponse(rate);
      const input = parseEarlyAccessInput(await request.json());
      const outcome = await registerEarlyAccess(store, { tenantId, input, idempotencyKey, privacyNoticeVersion: noticeVersion });
      const body = { status: 'received', correlationId: outcome.correlationId, message: 'Your Early Access request has been received.' };
      return NextResponse.json(body, { status: outcome.kind === 'created' ? 201 : 200 });
    } catch (error) {
      if (error instanceof EarlyAccessValidationError) return NextResponse.json({ error: error.message }, { status: 422 });
      if (error instanceof EarlyAccessConflictError) return NextResponse.json({ error: 'Request conflict. Please start a new request.' }, { status: 409 });
      const correlationId = createHash('sha256').update(`${Date.now()}:${Math.random()}`).digest('hex').slice(0, 24);
      return NextResponse.json({ error: 'Early Access registration is temporarily unavailable.', correlationId }, { status: 503 });
    }
  };
}

export const __resetEarlyAccessForTests = () => testStore.clear();
