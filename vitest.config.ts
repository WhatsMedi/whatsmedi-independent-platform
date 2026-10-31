import { defineConfig } from "vitest/config";
import { loadEnv } from "vite";
import { assertIsolatedTestTarget } from './src/whatsmedi/operations/testing/production-target-guard';

export default defineConfig(({ mode }) => {
  const loadedEnv = loadEnv(mode, process.cwd(), "");
  const effectiveEnv = { ...loadedEnv, ...process.env };
  assertIsolatedTestTarget(effectiveEnv);

  return {
    resolve: {
      tsconfigPaths: true,
    },
    test: {
      environment: "node",
      include: ["src/**/*.test.ts", "src/**/*.test.tsx"],

      // Load the real local environment for integration/E2E tests.
      // Explicit test-only values remain available alongside it.
      env: {
        ...effectiveEnv,
        ENCRYPTION_KEY:
          effectiveEnv.ENCRYPTION_KEY ??
          "0000000000000000000000000000000000000000000000000000000000000000",
        META_APP_SECRET:
          effectiveEnv.META_APP_SECRET ?? "test-meta-app-secret",
      },

      clearMocks: true,
    },
  };
});
