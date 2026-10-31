import { defineConfig } from 'vitest/config';
import isolated from './vitest.b2b-isolated.config';

export default defineConfig({
  ...isolated,
  test: {
    ...isolated.test,
    include: [
      'src/whatsmedi/operations/all-provider-activation.test.ts',
      'src/whatsmedi/operations/provider-activation.test.ts',
      'src/whatsmedi/operations/provider-security-lifecycle.test.ts',
      'src/whatsmedi/provider-experience/public-provider-entry.test.ts',
      'src/whatsmedi/provider-experience/b2b-synthetic-e2e.test.ts',
      'src/whatsmedi/carenetwork/provider-workflow-packs.test.ts',
      'src/whatsmedi/carenetwork/provider-workflow-execution.test.ts',
      'src/whatsmedi/carenetwork/provider-referral-journey.test.ts',
    ],
    testNamePattern: undefined,
    fileParallelism: false,
    maxWorkers: 1,
  },
});
