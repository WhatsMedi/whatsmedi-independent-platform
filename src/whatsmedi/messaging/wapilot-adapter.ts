/**
 * WhatsMedi-owned messaging boundary. WaPilot is intentionally replaceable:
 * this adapter does not make network calls or imply a live provider.
 */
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
  reason: 'not_configured'
}>

export interface WaPilotAdapter {
  deliver(request: MessagingDeliveryRequest): Promise<MessagingDeliveryResult>
}

export class UnconfiguredWaPilotAdapter implements WaPilotAdapter {
  async deliver(_request: MessagingDeliveryRequest): Promise<MessagingDeliveryResult> {
    return { status: 'unavailable', provider: 'wapilot', reason: 'not_configured' }
  }
}
