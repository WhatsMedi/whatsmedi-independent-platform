import { defineConfig } from 'vitest/config';
import isolated from './vitest.gate7-safe.config';
export default defineConfig({
  ...isolated,
  test: {
    ...isolated.test,
    include: ['src/**/*.test.{ts,tsx}'],
    exclude: [
      '**/*production*e2e.test.ts',
      '**/*live*.test.ts',
      'src/whatsmedi/operations/batch2*.test.ts',
    ],
    fileParallelism: false,
  },
});
