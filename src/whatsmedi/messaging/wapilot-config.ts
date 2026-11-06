/**
 * Server-only WAPilot configuration gate.
 *
 * WAPilot publicly advertises API/webhook access, but the concrete endpoint,
 * authentication and signature contract is account-specific and is not
 * published in the public documentation. Keep external delivery disabled until
 * WhatsMedi has verified those values with an owned test number.
 */

export type WaPilotConfig = Readonly<{
  apiBaseUrl: string
  apiToken: string
  webhookSecret: string
  accountId: string
  testRecipient: string
  contractVersion: string
}>

export type WaPilotConfigResult =
  | Readonly<{ status: 'unavailable'; reason: 'not_configured' | 'contract_unverified' }>
  | Readonly<{ status: 'configured'; config: WaPilotConfig }>

const SERVER_ONLY_KEYS = [
  'WAPILOT_API_BASE_URL',
  'WAPILOT_API_TOKEN',
  'WAPILOT_WEBHOOK_SECRET',
  'WAPILOT_ACCOUNT_ID',
  'WAPILOT_TEST_RECIPIENT',
  'WAPILOT_CONTRACT_VERSION',
] as const

export function readWaPilotConfig(env: Record<string, string | undefined> = process.env): WaPilotConfigResult {
  // Never accept public/client variables for a provider credential.
  if (Object.keys(env).some((key) => key.startsWith('NEXT_PUBLIC_WAPILOT_') && env[key])) {
    return { status: 'unavailable', reason: 'contract_unverified' }
  }

  const values = Object.fromEntries(SERVER_ONLY_KEYS.map((key) => [key, env[key]?.trim()])) as Record<
    (typeof SERVER_ONLY_KEYS)[number],
    string | undefined
  >
  const hasAny = SERVER_ONLY_KEYS.some((key) => Boolean(values[key]))
  if (!hasAny) return { status: 'unavailable', reason: 'not_configured' }

  // A configuration is not operationally usable until the vendor contract has
  // been verified. The literal marker prevents accidental live calls.
  if (values.WAPILOT_CONTRACT_VERSION !== 'verified') {
    return { status: 'unavailable', reason: 'contract_unverified' }
  }
  if (SERVER_ONLY_KEYS.some((key) => !values[key])) {
    return { status: 'unavailable', reason: 'not_configured' }
  }

  try {
    const url = new URL(values.WAPILOT_API_BASE_URL!)
    if (url.protocol !== 'https:') return { status: 'unavailable', reason: 'contract_unverified' }
    return {
      status: 'configured',
      config: {
        apiBaseUrl: url.origin,
        apiToken: values.WAPILOT_API_TOKEN!,
        webhookSecret: values.WAPILOT_WEBHOOK_SECRET!,
        accountId: values.WAPILOT_ACCOUNT_ID!,
        testRecipient: values.WAPILOT_TEST_RECIPIENT!,
        contractVersion: values.WAPILOT_CONTRACT_VERSION!,
      },
    }
  } catch {
    return { status: 'unavailable', reason: 'contract_unverified' }
  }
}
