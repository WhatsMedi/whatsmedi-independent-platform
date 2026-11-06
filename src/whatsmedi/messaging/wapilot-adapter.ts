/**
 * WhatsMedi-owned messaging boundary. WaPilot is intentionally replaceable:
 * this adapter does not make network calls or imply a live provider. The
 * concrete WAPilot HTTP contract is account-gated and therefore must not be
 * guessed from marketing pages.
 */
import { readWaPilotConfig } from './wapilot-config'
export type MessagingDeliveryRequest = Readonly<{
  tenantId: string
  conversationId: string
  recipient: string
  body: string
  idempotencyKey: string
}>

export type MessagingDeliveryResult = Readonly<{
  status: 'unavailable'
  provider: 'wapilot'
  reason: 'not_configured' | 'contract_unverified'
}>

export interface WaPilotAdapter {
  deliver(request: MessagingDeliveryRequest): Promise<MessagingDeliveryResult>
}

export class UnconfiguredWaPilotAdapter implements WaPilotAdapter {
  constructor(private readonly reason: MessagingDeliveryResult['reason'] = 'not_configured') {}

  async deliver(_request: MessagingDeliveryRequest): Promise<MessagingDeliveryResult> {
    return { status: 'unavailable', provider: 'wapilot', reason: this.reason }
  }
}

/**
 * Returns the only safe adapter available until WAPilot supplies a verified
 * endpoint/authentication/webhook contract for this account. Even a complete
 * secret set intentionally remains disabled here; this prevents accidental
 * external calls and keeps the integration fail-closed.
 */
export function createWaPilotAdapter(): WaPilotAdapter {
  const config = readWaPilotConfig()
  return new UnconfiguredWaPilotAdapter(config.status === 'configured' ? 'contract_unverified' : config.reason)
}
