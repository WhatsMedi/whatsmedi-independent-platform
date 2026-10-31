import { checkRateLimitBackendHealth } from '@/lib/rate-limit';
import { isMetaIntegrationConfigured } from '@/lib/runtime-config';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function checkSupabaseBackendHealth(): Promise<boolean> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey) return false;

  try {
    const response = await fetch(
      `${supabaseUrl.replace(/\/+$/, '')}/rest/v1/accounts?select=id&limit=0`,
      {
        headers: {
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
        },
        cache: 'no-store',
        signal: AbortSignal.timeout(5_000),
      },
    );
    return response.ok;
  } catch {
    return false;
  }
}

export async function GET() {
  const [redisReady, databaseReady] = await Promise.all([
    checkRateLimitBackendHealth(),
    checkSupabaseBackendHealth(),
  ]);
  const ready = redisReady && databaseReady;
  return Response.json(
    {
      status: ready ? 'ok' : 'unavailable',
      integrations: {
        meta: isMetaIntegrationConfigured() ? 'configured' : 'disabled',
        database: databaseReady ? 'ok' : 'unavailable',
        redis: redisReady ? 'ok' : 'unavailable',
      },
    },
    {
      status: ready ? 200 : 503,
      headers: { 'Cache-Control': 'no-store' },
    },
  );
}
