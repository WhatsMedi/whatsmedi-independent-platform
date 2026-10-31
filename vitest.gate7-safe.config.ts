import { defineConfig } from 'vitest/config';
import b2bConfig from './vitest.b2b-isolated.config';

export default defineConfig({
  ...b2bConfig,
  test: {
    ...b2bConfig.test,
    testNamePattern: /^(?!.*composes (HOSPITAL|DIAGNOSTIC_LAB|PHARMACY|HOMECARE|WELLNESS) without inventing operational engines).*$/,
    include: [
      ...(b2bConfig.test?.include ?? []),
      'src/whatsmedi/operations/testing/production-target-guard.test.ts',
      'src/whatsmedi/operations/testing/gate7-capacity-recovery.test.ts',
      'src/lib/runtime-config.test.ts',
      'src/lib/deployment-config.test.ts',
      'src/lib/rate-limit.test.ts',
      'src/lib/broadcast-retry.test.ts',
      'src/lib/whatsapp/encryption.test.ts',
      'src/lib/whatsapp/webhook-signature.test.ts',
      'src/lib/webhooks/deliver.test.ts',
      'src/app/api/health/route.test.ts',
      'src/app/api/whatsapp/webhook/route.test.ts',
      'src/whatsmedi/medcaregpt/action-execution.test.ts',
    ],
  },
});
