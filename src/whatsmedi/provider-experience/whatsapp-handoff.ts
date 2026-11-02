import type { SupabaseClient } from '@supabase/supabase-js';
import { verifyMetaWebhookSignature } from '@/lib/whatsapp/webhook-signature';
import { sendMessageToConversation } from '@/lib/whatsapp/send-message';
import { authorizeAccountAccess } from '@/whatsmedi/operations/account-authorization';
import { createProviderHandoff, recognisedProviderSummary } from './service';
import { assertWhatsMediOrigin } from '@/lib/independent-runtime';

type SignedEnvelope = { entry?: { changes?: { value?: { metadata?: { phone_number_id?: string }; messages?: { id?: string; from?: string; from_user_id?: string; type?: string; text?: { body?: string } }[] } }[] }[] };

/** Server-only call from the signed webhook. Never accept an actor or phone lookup from a client. */
export async function handleSignedProviderInbound(db: SupabaseClient, input: {
  rawBody: string; signature: string | null; accountId: string; contactId: string;
  conversationId: string; messageId: string; phoneNumberId: string;
}) {
  const audit = async (reason: string) => {
    const { error } = await db.from('whatsmedi_ai_audit').insert({ account_id: input.accountId,
      correlation_id: input.messageId, action: 'gate2.provider.signed_inbound', metadata: { decision: 'denied', reason } });
    if (error) throw new Error('Provider denial audit unavailable');
    return { status: 'denied' as const };
  };
  if (!verifyMetaWebhookSignature(input.rawBody,input.signature)) return audit('invalid_signature');
  let envelope: SignedEnvelope;
  try { envelope=JSON.parse(input.rawBody); } catch { return audit('invalid_envelope'); }
  const candidates=(envelope.entry??[]).flatMap(e=>(e.changes??[]).flatMap(c=>c.value?.metadata?.phone_number_id===input.phoneNumberId ? c.value.messages??[] : []))
    .filter(m=>m.id===input.messageId && m.type==='text' && m.text?.body?.trim().toLowerCase()==='/provider');
  if(candidates.length!==1) return audit('signed_message_mismatch');
  const message=candidates[0];
  // An origin is server configuration, never derived from a sender-controlled Host header.
  const configuredOrigin=process.env.NEXT_PUBLIC_SITE_URL || process.env.NEXT_PUBLIC_APP_URL;
  let origin: URL;
  try { origin=new URL(assertWhatsMediOrigin(configuredOrigin||'')); if(origin.protocol!=='https:' && !(origin.protocol==='http:' && ['localhost','127.0.0.1'].includes(origin.hostname))) throw new Error();
    if(origin.username||origin.password) throw new Error();
  } catch { return audit('workspace_origin_unconfigured'); }
  const { data, error }=await db.rpc('whatsmedi_claim_provider_inbound',{
    p_account:input.accountId,p_contact:input.contactId,p_conversation:input.conversationId,
    p_message:input.messageId,p_phone_number_id:input.phoneNumberId,
    p_sender_phone:(message.from??'').replace(/\D/g,''),p_sender_user_id:message.from_user_id??'',
  });
  if(error) throw new Error('Provider identity boundary unavailable');
  if(data?.denied) return {status:'denied' as const};
  const actor=await authorizeAccountAccess(db,{userId:data.userId as string,requestedAccountId:input.accountId,minimumRole:'agent'});
  const summary=await recognisedProviderSummary(db,actor);
  const handoff=await createProviderHandoff(db,actor,'/provider');
  // Counts only. The link still requires the same authenticated account/actor.
  const content=`WhatsMedi One: ${summary.counts.appointmentsToday??0} appointments today; ${summary.counts.pendingFollowUps??0} pending follow-ups; ${summary.counts.openTasks??0} open tasks. Sign in to view details: ${origin.origin}${handoff.url}`;
  try {
    await sendMessageToConversation(db,actor.accountId,{conversationId:input.conversationId,messageType:'text',contentText:content});
    const {error: auditError}=await db.from('whatsmedi_ai_audit').insert({account_id:input.accountId,correlation_id:input.messageId,action:'gate2.provider.handoff_sent',metadata:{actorId:actor.userId,decision:'allowed'}});
    if(auditError) throw new Error('Handoff delivery audit unavailable');
    return {status:'sent' as const};
  } catch {
    await audit('delivery_uncertain_no_automatic_retry');
    return {status:'uncertain' as const};
  }
}
