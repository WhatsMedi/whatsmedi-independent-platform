import type { SupabaseClient } from '@supabase/supabase-js';
import { verifyMetaWebhookSignature } from '@/lib/whatsapp/webhook-signature';
import { createGate4Runtime } from './gate4-runtime';
import { createGate5Runtime } from './gate5-runtime';
type Envelope = {
  entry?: {
    changes?: {
      value?: {
        metadata?: { phone_number_id?: string };
        messages?: {
          id?: string;
          from?: string;
          from_user_id?: string;
          type?: string;
          text?: { body?: string };
        }[];
      };
    }[];
  }[];
};
export interface Gate4Inbound {
  rawBody: string;
  signature: string | null;
  accountId: string;
  contactId: string;
  conversationId: string;
  messageId: string;
  phoneNumberId: string;
}
/** Called from the signed webhook, with persisted inbound context. No caller-supplied actor. */
export async function handleSignedGate4Inbound(
  db: SupabaseClient,
  input: Gate4Inbound,
  workflow: 'gate4' | 'gate5' = 'gate4'
) {
  const deny = async (reason: string) => {
    const { error } = await db.from('whatsmedi_ai_audit').insert({
      account_id: input.accountId,
      correlation_id: input.messageId,
      action: 'gate4.inbound.denied',
      metadata: { reason, contactId: input.contactId },
    });
    if (error) throw new Error('Gate 4 denial audit unavailable');
    return {
      status: 'rejected' as const,
      message: 'Operational request denied.',
    };
  };
  if (!verifyMetaWebhookSignature(input.rawBody, input.signature))
    return deny('invalid_signature');
  let envelope: Envelope;
  try {
    envelope = JSON.parse(input.rawBody);
  } catch {
    return deny('invalid_envelope');
  }
  let messages;
  try {
    messages = (envelope.entry ?? [])
      .flatMap((e) =>
        (e.changes ?? []).flatMap((c) =>
          c.value?.metadata?.phone_number_id === input.phoneNumberId
            ? (c.value.messages ?? [])
            : []
        )
      )
      .filter((m) => m.id === input.messageId && m.type === 'text');
  } catch {
    return deny('invalid_envelope');
  }
  if (messages.length !== 1) return deny('signed_message_mismatch');
  const message = messages[0],
    text = message.text?.body ?? '';
  const command = workflow === 'gate5' ? /^\/health\s+supply\.appointment\s+/i : /^\/health\s+workflow\.appointment\s+/i;
  if (!command.test(text))
    return deny('unsupported_intent');
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(
      text.replace(command, '')
    );
    const allowed = [
      'providerId',
      'serviceId',
      'scheduledAt',
      'appointmentType',
      'confirmed',
      'idempotencyKey',
      'actionId',
      ...(workflow === 'gate5' ? ['matchId'] : []),
    ];
    if (
      !body ||
      typeof body !== 'object' ||
      Array.isArray(body) ||
      Object.keys(body).some((k) => !allowed.includes(k))
    )
      throw Error();
  } catch {
    return deny('malformed_action');
  }
  const [config, conversation, stored, contact] = await Promise.all([
    db
      .from('whatsapp_config')
      .select('account_id')
      .eq('account_id', input.accountId)
      .eq('phone_number_id', input.phoneNumberId)
      .eq('status', 'connected')
      .single(),
    db
      .from('conversations')
      .select('contact_id')
      .eq('id', input.conversationId)
      .eq('account_id', input.accountId)
      .eq('contact_id', input.contactId)
      .single(),
    db
      .from('messages')
      .select('content_text')
      .eq('conversation_id', input.conversationId)
      .eq('message_id', input.messageId)
      .eq('sender_type', 'customer')
      .single(),
    db
      .from('contacts')
      .select('id,phone,wa_user_id,name')
      .eq('id', input.contactId)
      .eq('account_id', input.accountId)
      .single(),
  ]);
  if (
    config.error ||
    !config.data ||
    conversation.error ||
    !conversation.data ||
    stored.error ||
    stored.data?.content_text !== text ||
    contact.error ||
    !contact.data
  )
    return deny('persisted_context_mismatch');
  const senderMatches = message.from_user_id
    ? contact.data.wa_user_id === message.from_user_id
    : Boolean(
        message.from &&
        String(contact.data.phone).replace(/\D/g, '') ===
          message.from.replace(/\D/g, '')
      );
  if (!senderMatches) return deny('signed_sender_mismatch');
  const string = (name: string) =>
    typeof body[name] === 'string' ? (body[name] as string) : '';
  return (workflow === 'gate5' ? createGate5Runtime(db) : createGate4Runtime(db)).execute({
    contact: {
      accountId: input.accountId,
      externalContactId: input.contactId,
      phone: contact.data.phone ?? '',
      waUserId: contact.data.wa_user_id ?? null,
      name: contact.data.name ?? null,
      source: 'whatsapp',
    },
    actorId: input.contactId,
    correlationId: input.messageId,
    idempotencyKey: string('idempotencyKey') || input.messageId,
    actionId: string('actionId') || 'appointment.create',
    providerId: string('providerId'),
    serviceId: string('serviceId'),
    ...(workflow === 'gate5' ? { matchId: string('matchId') } : {}),
    scheduledAt: string('scheduledAt'),
    appointmentType: string('appointmentType'),
    userConfirmed: body.confirmed === true,
  });
}
