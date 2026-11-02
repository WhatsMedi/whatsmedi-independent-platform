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

/** Reject legacy WACRM/hosted origins whenever a server builds a link. */
export function assertWhatsMediOrigin(value: string): string {
  const url = new URL(value)
  if (url.username || url.password || /wacrm|railway\.app/i.test(url.hostname)) {
    throw new Error('Independent WhatsMedi runtime forbids legacy external origins')
  }
  return url.origin
}

export const independentRuntimeEnvKeys = FORBIDDEN_WACRM_ENV
