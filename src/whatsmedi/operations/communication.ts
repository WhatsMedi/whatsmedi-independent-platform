import type { SupabaseClient } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';
import { sendMessageToConversation } from '@/lib/whatsapp/send-message';
import { operate, type Operator } from './service';

/** A fresh claim key deliberately cannot replay a previously claimed send. Reconcile uncertain sends manually. */
export async function sendJourneyCommunication(
  db: SupabaseClient,
  actor: Operator,
  journeyId: string,
  communicationId: string
) {
  const claim = await operate(db, actor, randomUUID(), 'communication_claim', {
    journeyId,
    communicationId,
  });
  let messageId: string;
  try {
    const sent = await sendMessageToConversation(db, actor.accountId, {
      conversationId: claim.conversation_id,
      messageType: 'text',
      contentText: claim.content,
    });
    messageId = sent.messageId;
  } catch {
    await operate(db, actor, randomUUID(), 'communication_result', {
      journeyId,
      communicationId,
      status: 'uncertain',
      errorCode: 'send_or_persistence_unconfirmed',
    });
    throw new Error('Message delivery is uncertain; reconcile before retrying');
  }
  return operate(db, actor, randomUUID(), 'communication_result', {
    journeyId,
    communicationId,
    status: 'sent',
    messageId,
  });
}
