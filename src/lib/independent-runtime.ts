const FORBIDDEN_WACRM_ENV = [
  'WACRM_BASE_URL',
  'WACRM_API_KEY',
  'WHATSMEDI_WACRM_ORIGIN',
] as const

/**
 * Enforces the independent deployment boundary. A preview must fail closed if
 * a legacy WACRM connection is accidentally injected into its environment.
 */
export function assertIndependentRuntime(env: NodeJS.ProcessEnv = process.env): void {
  const configured = FORBIDDEN_WACRM_ENV.filter((name) => Boolean(env[name]?.trim()))
  if (configured.length > 0) {
    throw new Error(`Independent WhatsMedi runtime forbids WACRM configuration: ${configured.join(', ')}`)
  }
}

export const independentRuntimeEnvKeys = FORBIDDEN_WACRM_ENV
