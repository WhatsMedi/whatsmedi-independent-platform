import { validateProductionEnvironment } from './src/lib/runtime-config';
import { assertIndependentRuntime } from './src/lib/independent-runtime';

export function register() {
  assertIndependentRuntime();
  if (
    process.env.NODE_ENV === 'production' &&
    process.env.NEXT_PHASE !== 'phase-production-build' &&
    process.env.VERCEL_ENV === 'production'
  ) {
    validateProductionEnvironment();
  }
}
