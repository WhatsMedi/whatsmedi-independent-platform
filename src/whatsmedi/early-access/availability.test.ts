import { describe, expect, it } from 'vitest';
import {
  earlyAccessAllowedOrigin,
  earlyAccessNoticePath,
  isEarlyAccessConfigured,
  isProtectedEarlyAccessPreview,
  type EarlyAccessEnvironment,
} from './availability';

const preview: EarlyAccessEnvironment = {
  NODE_ENV: 'production',
  VERCEL_ENV: 'preview',
  EARLY_ACCESS_COLLECTION_ENABLED: 'true',
  EARLY_ACCESS_COLLECTION_TENANT_ID: '11111111-1111-4111-8111-111111111111',
  EARLY_ACCESS_PRIVACY_NOTICE_VERSION: 'approved-v1',
  EARLY_ACCESS_PRIVACY_NOTICE_URL: '/legal/early-access-privacy',
  EARLY_ACCESS_ALLOWED_ORIGIN: 'https://whatsmedi-independent-platform-preview.vercel.app',
  NEXT_PUBLIC_SUPABASE_URL: 'https://synthetic.supabase.co',
  SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_' + 'synthetic_unit_only',
  NEXT_PUBLIC_SUPABASE_ANON_KEY: 'sb_publishable_synthetic_unit_only',
  ENCRYPTION_KEY: 'a'.repeat(64),
  REDIS_URL: 'rediss://synthetic.example.invalid',
};

describe('Early Access activation policy', () => {
  it('permits an explicitly configured protected Preview despite NODE_ENV=production', () => {
    expect(isProtectedEarlyAccessPreview(preview)).toBe(true);
    expect(isEarlyAccessConfigured(preview)).toBe(true);
    expect(earlyAccessAllowedOrigin(preview)).toBe('https://whatsmedi-independent-platform-preview.vercel.app');
    expect(earlyAccessNoticePath(preview)).toBe('/legal/early-access-privacy');
  });
  it('always denies Vercel production even when all other flags are set', () => {
    expect(isEarlyAccessConfigured({ ...preview, VERCEL_ENV: 'production' })).toBe(false);
    expect(isEarlyAccessConfigured({ ...preview, VERCEL_ENV: undefined })).toBe(false);
  });
  it('fails closed for disabled collection, missing identity, missing notice or missing Redis', () => {
    expect(isEarlyAccessConfigured({ ...preview, EARLY_ACCESS_COLLECTION_ENABLED: 'false' })).toBe(false);
    expect(isEarlyAccessConfigured({ ...preview, EARLY_ACCESS_COLLECTION_TENANT_ID: '' })).toBe(false);
    expect(isEarlyAccessConfigured({ ...preview, EARLY_ACCESS_PRIVACY_NOTICE_URL: undefined })).toBe(false);
    expect(isEarlyAccessConfigured({ ...preview, REDIS_URL: undefined })).toBe(false);
    expect(isEarlyAccessConfigured({ ...preview, ENCRYPTION_KEY: undefined })).toBe(false);
    expect(isEarlyAccessConfigured({ ...preview, SUPABASE_SERVICE_ROLE_KEY: 'sb_publishable_not_secret' })).toBe(false);
    expect(isEarlyAccessConfigured({ ...preview, EARLY_ACCESS_ALLOWED_ORIGIN: undefined })).toBe(false);
  });
  it('rejects legacy plural and comma-separated origin configuration in protected Preview', () => {
    expect(isEarlyAccessConfigured({ ...preview, EARLY_ACCESS_ALLOWED_ORIGIN: undefined, EARLY_ACCESS_ALLOWED_ORIGINS: 'https://one.example.invalid,https://two.example.invalid' })).toBe(false);
    expect(earlyAccessAllowedOrigin({ ...preview, EARLY_ACCESS_ALLOWED_ORIGIN: 'https://one.example.invalid,https://two.example.invalid' })).toBeNull();
  });
  it('rejects unsafe notice paths and origin URLs', () => {
    expect(earlyAccessNoticePath({ ...preview, EARLY_ACCESS_PRIVACY_NOTICE_URL: '//evil.example' })).toBeNull();
    expect(earlyAccessNoticePath({ ...preview, EARLY_ACCESS_PRIVACY_NOTICE_URL: 'https://evil.example' })).toBeNull();
    expect(earlyAccessAllowedOrigin({ ...preview, EARLY_ACCESS_ALLOWED_ORIGIN: 'http://evil.example' })).toBeNull();
    expect(earlyAccessAllowedOrigin({ ...preview, EARLY_ACCESS_ALLOWED_ORIGIN: 'https://evil.example/path' })).toBeNull();
  });
});
