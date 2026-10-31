import { defineConfig } from 'vitest/config';
import isolated from './vitest.gate7-safe.config';
export default defineConfig({
  ...isolated,
  test: {
    ...isolated.test,
    include: [
      'src/whatsmedi/pharmacy-bridge/**/*.test.ts',
      'src/lib/integrations/**/*.test.ts',
      'src/whatsmedi/health-os/health-os.test.ts',
      'src/whatsmedi/medcaregpt/gate-1-production-real-e2e.test.ts',
      'src/whatsmedi/medcaregpt/gate4-e2e.test.ts',
      'src/whatsmedi/carenetwork/gate5.test.ts',
      'src/whatsmedi/operations/spines.test.ts',
      'src/whatsmedi/operations/provider-signup.test.ts',
      'src/whatsmedi/agent-runtime/capability-gate.test.ts',
      'src/whatsmedi/medcaregpt/action-execution.test.ts',
      'src/whatsmedi/medcaregpt/action-orchestrator.test.ts',
    ],
    fileParallelism: false,
  },
});
