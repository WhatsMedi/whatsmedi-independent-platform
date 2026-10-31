import { defineConfig } from 'vitest/config';
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    environment: 'node',
    include: ['src/whatsmedi/health-os/testing/runtime-reader.case.ts'],
  },
});
