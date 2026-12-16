import type { SupabaseClient } from '@supabase/supabase-js'
import { verifyMetaWebhookSignature } from '@/lib/whatsapp/webhook-signature'
import { advanceOnboardingText } from './onboarding-text'
import { createOnboardingSession, normalizeWhatsAppSender, type OnboardingSession } from './onboarding-state'
import { isWhatsAppOnboardingStart } from './whatsapp-handoff'
import { pharmacyOnboardingGuidance } from './pharmacy-onboarding-guidance'
import { isPrivatePharmacyPreviewConfigured } from '../pharmacy-network/private-preview-config'

type Envelope = { entry?: { changes?: { value?: { metadata?: { phone_number_id?: string }; messages?: { id?: string; type?: string; from?: string; from_user_id?: string; text?: { body?: string } }[] } }[] }[] }
export type SignedOnboardingInput = { accountId: string; conversationId: string; messageId: string; phoneNumberId: string; rawBody: string; signature: string | null }
type Stored = { id: string; version: number; session: OnboardingSession | Record<string, never>; text: string; duplicate: boolean; outboxId?: string }

/** Adapter-neutral intake persistence behind the existing Meta verifier.
 * WaPilot must supply its own verified-envelope adapter; it is not treated as Meta.
 * Queueing never claims that a message was sent or that onboarding activated access.
 */
export async function handleSignedOnboarding(db: SupabaseClient, input: SignedOnboardingInput): Promise<{ handled: boolean; state?: 'queued' | 'suppressed'; duplicate?: boolean }> {
  if (!verifyMetaWebhookSignature(input.rawBody, input.signature)) throw new Error('Verified WhatsApp inbound required')
  const envelope = JSON.parse(input.rawBody) as Envelope
  const candidates = (envelope.entry ?? []).flatMap(entry => (entry.changes ?? []).flatMap(change => change.value?.metadata?.phone_number_id === input.phoneNumberId ? change.value.messages ?? [] : []))
    .filter(message => message.id === input.messageId && message.type === 'text')
  if (candidates.length !== 1 || typeof candidates[0].text?.body !== 'string' || !candidates[0].text.body) throw new Error('Signed onboarding message mismatch')
  const message = candidates[0], text = message.text!.body!
  // Existing authorised healthcare/provider commands keep their own boundary.
  if (/^\/(?:health|provider)(?:\s|$)/i.test(text.trim())) return {handled:false}
  const create = isWhatsAppOnboardingStart(text)
  const loaded = await db.rpc('whatsmedi_whatsapp_onboarding_read', {
    p_account: input.accountId, p_conversation: input.conversationId, p_message: input.messageId,
    p_phone_number_id: input.phoneNumberId, p_sender_phone: (message.from ?? '').replace(/\D/g, ''),
    p_sender_user_id: message.from_user_id ?? '', p_create: create,
  })
  if (loaded.error) throw new Error('Onboarding persistence unavailable')
  const stored = loaded.data as Stored | null
  if (!stored) return { handled: false }
  if (stored.duplicate) return { handled: true, duplicate: true }
  if (stored.text !== text || !stored.id || !Number.isInteger(stored.version)) throw new Error('Stored onboarding inbound mismatch')
  const session = stored.version === 0
    ? createOnboardingSession(input.accountId, normalizeWhatsAppSender(message.from_user_id ?? (message.from ?? '').replace(/\D/g,'')), stored.id)
    : stored.session as OnboardingSession
  if (session.tenantId !== input.accountId || session.id !== stored.id) throw new Error('Onboarding session scope mismatch')
  const control = /^(help|resume|continue|status|edit(?: name| language| role| details)?|correct|back|stop|unsubscribe|cancel|start)$/i.test(text.trim())
  const pharmacyOrigin = process.env.WHATSMEDI_WPN_WHATSAPP_GUIDANCE_ENABLED === 'true' &&
    isPrivatePharmacyPreviewConfigured(process.env, false) ? process.env.WHATSMEDI_WPN_PRIVATE_ORIGIN : undefined
  const pharmacyGuidance = pharmacyOnboardingGuidance(session, text, pharmacyOrigin)
  if (['ONBOARDING_RECORDED','VERIFY_PENDING'].includes(session.state) && !control && !pharmacyGuidance) return {handled:false}
  const result = advanceOnboardingText(session, input.messageId, text, pharmacyOrigin)
  const committed = await db.rpc('whatsmedi_whatsapp_onboarding_commit', {
    p_account: input.accountId, p_conversation: input.conversationId, p_message: input.messageId,
    p_version: stored.version, p_session: { ...result.session, eventIds: result.session.eventIds.slice(-64) },
    p_reply: result.reply, p_template: result.outbox.template,
  })
  if (committed.error) throw new Error('Onboarding commit requires retry')
  if (!committed.data || !['queued','suppressed'].includes(committed.data.state)) throw new Error('Onboarding outbox unavailable')
  return {handled:true,state:committed.data.state,duplicate:committed.data.duplicate === true}
}
