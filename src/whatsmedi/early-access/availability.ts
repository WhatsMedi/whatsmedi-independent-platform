import { validateProductionEnvironment } from '@/lib/runtime-config';
import { isServerSupabaseKey } from './supabase-store';

/** Server-only activation policy. Never enable data collection in Vercel Production. */
export interface EarlyAccessEnvironment extends Record<string, string | undefined> {
  EARLY_ACCESS_COLLECTION_ENABLED?: string;
  EARLY_ACCESS_COLLECTION_TENANT_ID?: string;
  EARLY_ACCESS_PRIVACY_NOTICE_VERSION?: string;
  EARLY_ACCESS_PRIVACY_NOTICE_URL?: string;
  EARLY_ACCESS_ALLOWED_ORIGIN?: string;
  NEXT_PUBLIC_SITE_URL?: string;
  NEXT_PUBLIC_SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  REDIS_URL?: string;
  NEXT_PUBLIC_SUPABASE_ANON_KEY?: string;
  ENCRYPTION_KEY?: string;
  VERCEL_ENV?: string;
  NODE_ENV?: string;
}

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isProtectedEarlyAccessPreview(env: EarlyAccessEnvironment): boolean {
  // NODE_ENV is "production" in a Vercel Preview; VERCEL_ENV is authoritative there.
  // Local development remains testable, but the production target is always denied.
  return env.VERCEL_ENV === 'preview' || (!env.VERCEL_ENV && env.NODE_ENV !== 'production');
}

export function earlyAccessNoticePath(env: EarlyAccessEnvironment): string | null {
  const value = env.EARLY_ACCESS_PRIVACY_NOTICE_URL?.trim();
  // Require an explicitly approved *internal* notice, not a marketing or trust page.
  if (!value || !/^\/[a-zA-Z0-9/_-]+$/.test(value) || value.startsWith('//')) return null;
  return value;
}

export function earlyAccessAllowedOrigin(env: EarlyAccessEnvironment): string | null {
  const value = env.EARLY_ACCESS_ALLOWED_ORIGIN ?? env.NEXT_PUBLIC_SITE_URL;
  if (!value) return null;
  try {
    const url = new URL(value);
    const local = ['localhost', '127.0.0.1'].includes(url.hostname);
    if (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) return null;
    if (url.username || url.password || url.pathname !== '/' || url.search || url.hash) return null;
    return url.origin;
  } catch { return null; }
}

export function isEarlyAccessConfigured(env: EarlyAccessEnvironment): boolean {
  if (env.EARLY_ACCESS_COLLECTION_ENABLED !== 'true' ||
    !isProtectedEarlyAccessPreview(env) ||
    !uuid.test(env.EARLY_ACCESS_COLLECTION_TENANT_ID ?? '') ||
    !env.EARLY_ACCESS_PRIVACY_NOTICE_VERSION?.trim() ||
    !earlyAccessNoticePath(env) ||
    !earlyAccessAllowedOrigin(env) ||
    (env.VERCEL_ENV === 'preview' && !env.EARLY_ACCESS_ALLOWED_ORIGIN) ||
    !isServerSupabaseKey(env.SUPABASE_SERVICE_ROLE_KEY ?? '')) return false;
  try {
    // The shared rate limiter enforces this exact configuration in Vercel Preview,
    // because Next.js sets NODE_ENV=production even for preview deployments.
    validateProductionEnvironment(env);
    return true;
  } catch {
    return false;
  }
}
