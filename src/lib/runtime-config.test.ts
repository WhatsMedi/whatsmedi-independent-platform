import { describe, expect, it } from 'vitest';
import {
  isMetaIntegrationConfigured,
  RuntimeConfigurationError,
  validateProductionEnvironment,
} from './runtime-config';

const VALID = {
  NEXT_PUBLIC_SUPABASE_URL: 'https://project.example.supabase.co',
  NEXT_PUBLIC_SUPABASE_ANON_KEY: 'public-placeholder',
  SUPABASE_SERVICE_ROLE_KEY: 'server-placeholder',
  ENCRYPTION_KEY: 'a'.repeat(64),
  META_APP_SECRET: 'server-secret-placeholder',
  REDIS_URL: 'rediss://user:password@redis.example.invalid:6380/0',
};

describe('production environment validation', () => {
  it('accepts complete production configuration with secure URL schemes', () => {
    expect(() => validateProductionEnvironment(VALID)).not.toThrow();
  });

  it('accepts core production configuration without enabling Meta integration', () => {
    expect(() => validateProductionEnvironment({ ...VALID, META_APP_SECRET: undefined })).not.toThrow();
    expect(isMetaIntegrationConfigured({ ...VALID, META_APP_SECRET: undefined })).toBe(false);
    expect(isMetaIntegrationConfigured({ ...VALID, META_APP_SECRET: ' , ' })).toBe(false);
    expect(isMetaIntegrationConfigured(VALID)).toBe(true);
  });

  it('accepts a distinct valid previous encryption key during controlled rotation', () => {
    expect(() => validateProductionEnvironment({
      ...VALID,
      ENCRYPTION_KEY_PREVIOUS: 'b'.repeat(64),
    })).not.toThrow();
  });

  it('rejects invalid or duplicate previous encryption keys', () => {
    expect(() => validateProductionEnvironment({
      ...VALID,
      ENCRYPTION_KEY_PREVIOUS: 'invalid',
    })).toThrow(/ENCRYPTION_KEY_PREVIOUS.*64 hexadecimal/);
    expect(() => validateProductionEnvironment({
      ...VALID,
      ENCRYPTION_KEY_PREVIOUS: VALID.ENCRYPTION_KEY,
    })).toThrow(/ENCRYPTION_KEY_PREVIOUS.*must differ/);
  });

  it('rejects missing Redis and required server secrets without including values', () => {
    try {
      validateProductionEnvironment({ ...VALID, REDIS_URL: '', ENCRYPTION_KEY: '' });
      throw new Error('expected configuration rejection');
    } catch (error) {
      expect(error).toBeInstanceOf(RuntimeConfigurationError);
      expect((error as Error).message).toContain('REDIS_URL');
      expect((error as Error).message).toContain('ENCRYPTION_KEY');
      expect((error as Error).message).not.toContain('password');
    }
  });

  it('rejects invalid encryption key length and non-TLS Supabase URLs', () => {
    expect(() => validateProductionEnvironment({
      ...VALID,
      ENCRYPTION_KEY: 'f'.repeat(63),
      NEXT_PUBLIC_SUPABASE_URL: 'http://project.example.supabase.co',
    })).toThrow(/ENCRYPTION_KEY.*64 hexadecimal/);
  });

  it('rejects unsupported Redis schemes', () => {
    expect(() => validateProductionEnvironment({ ...VALID, REDIS_URL: 'https://redis.example.invalid' }))
      .toThrow(/REDIS_URL.*invalid scheme/);
  });

  it('allows the private Railway Redis endpoint over its internal network', () => {
    expect(() => validateProductionEnvironment({
      ...VALID,
      REDIS_URL: 'redis://default:password@redis.railway.internal:6379/0',
    })).not.toThrow();
  });

  it('continues rejecting plaintext Redis on public hosts', () => {
    expect(() => validateProductionEnvironment({
      ...VALID,
      REDIS_URL: 'redis://redis.example.invalid:6379/0',
    })).toThrow(/REDIS_URL.*invalid scheme/);
  });
});
