import { describe, expect, it } from 'vitest';
import { assertIsolatedTestTarget } from './production-target-guard';

describe('Gate 7 fail-closed integration target guard', () => {
  it.each(['https://tyaittqixrzufrqbppqb.supabase.co', 'https://TYAITTQIXRZ UFRQBPPQB.supabase.co'.replace(' ', '')])('rejects production URL %s', url => {
    expect(() => assertIsolatedTestTarget({ NEXT_PUBLIC_SUPABASE_URL: url })).toThrow(/Production/);
  });
  it('rejects production project declaration and pooler database target', () => {
    expect(() => assertIsolatedTestTarget({ NEXT_PUBLIC_SUPABASE_URL: 'http://localhost:54321', SUPABASE_PROJECT_REF: 'tyaittqixrzufrqbppqb' })).toThrow(/Production/);
    expect(() => assertIsolatedTestTarget({ NEXT_PUBLIC_SUPABASE_URL: 'http://localhost:54321', DATABASE_URL: 'postgres://postgres.tyaittqixrzufrqbppqb:synthetic@pooler.example:5432/postgres' })).toThrow(/Production/);
  });
  it('rejects production JWT even when the URL looks local', () => {
    const credential = `synthetic.${Buffer.from(JSON.stringify({ ref: 'tyaittqixrzufrqbppqb' })).toString('base64url')}.synthetic`;
    expect(() => assertIsolatedTestTarget({ NEXT_PUBLIC_SUPABASE_URL: 'http://localhost:54321', SUPABASE_SERVICE_ROLE_KEY: credential })).toThrow(/Production/);
  });
  it.each([undefined, '', 'not-a-url', 'https://unknown.supabase.co'])('fails closed for missing, malformed or undeclared target', value => {
    expect(() => assertIsolatedTestTarget({ NEXT_PUBLIC_SUPABASE_URL: value })).toThrow();
  });
  it.each(['http://localhost:54321', 'http://127.0.0.1:54321', 'https://b2b-test.invalid'])('permits isolated local/synthetic target %s', value => {
    expect(() => assertIsolatedTestTarget({ NEXT_PUBLIC_SUPABASE_URL: value })).not.toThrow();
  });
  it('requires explicit nonproduction project identity for hosted testing', () => {
    expect(() => assertIsolatedTestTarget({ NEXT_PUBLIC_SUPABASE_URL: 'https://abcdefghijklmnopqrst.supabase.co', GATE7_ISOLATED_SUPABASE_PROJECT_REF: 'abcdefghijklmnopqrst' })).not.toThrow();
    expect(() => assertIsolatedTestTarget({ NEXT_PUBLIC_SUPABASE_URL: 'https://abcdefghijklmnopqrst.supabase.co', GATE7_ISOLATED_SUPABASE_PROJECT_REF: 'other' })).toThrow();
  });
});
