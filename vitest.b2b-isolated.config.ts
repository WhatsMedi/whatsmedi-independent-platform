import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    environment: 'node',
    include: [
      'src/whatsmedi/operations/account-authorization.test.ts',
      'src/whatsmedi/operations/provider-signup.test.ts',
      'src/whatsmedi/provider-experience/experience.test.ts',
      'src/whatsmedi/provider-experience/whatsapp-handoff.test.ts',
      'src/whatsmedi/provider-experience/b2b-synthetic-e2e.test.ts',
    ],
    testNamePattern: /^(?!.*composes .* without inventing operational engines).*$/,
    setupFiles: ['src/whatsmedi/operations/testing/b2b-network-guard.ts'],
    env: {
      NEXT_PUBLIC_SUPABASE_URL: 'https://b2b-test.invalid',
      NEXT_PUBLIC_SUPABASE_ANON_KEY: 'synthetic-public-key',
      SUPABASE_SERVICE_ROLE_KEY: 'synthetic-service-key',
      NEXT_PUBLIC_SITE_URL: 'https://b2b-test.invalid',
      ENCRYPTION_KEY: '0'.repeat(64),
      META_APP_SECRET: 'synthetic-signature-secret',
      REDIS_URL: '',
    },
    clearMocks: true,
    fileParallelism: false,
  },
});
