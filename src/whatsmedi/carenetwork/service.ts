import type { SupabaseClient } from '@supabase/supabase-js';
import {
  isAccountAuthorization,
  type AccountAuthorization,
} from '../operations/account-authorization';
import { OperationalError } from '../operations/service';
import type { ServiceRequestState } from './service-request-contract';

export type ProviderState =
  'reserved' | 'accepted' | 'rejected' | 'cancelled' | 'failed' | 'completed';
/** The only provider-originated mutations exposed by the versioned Gate 5 contract. */
export const PROVIDER_REQUEST_ACTIONS = [
  'ACCEPT',
  'REJECT',
  'REQUEST_CLARIFICATION',
  'UPDATE_STATUS',
  'COMPLETE',
] as const;
export type ProviderRequestAction = (typeof PROVIDER_REQUEST_ACTIONS)[number];
/** Legacy supply states are intentionally distinct from the universal request contract. */
export type ProviderRequestContractState = Extract<
  ServiceRequestState,
  'ACKNOWLEDGED' | 'ACCEPTED' | 'DECLINED' | 'CANCELLED' | 'COMPLETED'
>;
export interface ProviderRequest {
  clarification?: {
    interactionId: string;
    question: string;
    status: 'awaiting_seeker_reply' | 'seeker_replied';
    reply: string | null;
  } | null;
  requestId: string;
  state: ProviderState;
  version: number;
  reservationExpiresAt: string;
  reservationExpired: boolean;
  correlationId: string;
  serviceId: string;
  startsAt: string;
  endsAt: string;
  timezone: string;
}
export async function supplyRpc<T>(
  db: SupabaseClient,
  actor: AccountAuthorization,
  name: string,
  input: Record<string, unknown>
): Promise<T> {
  if (!isAccountAuthorization(actor))
    throw new OperationalError(
      'Current account authorization required',
      '42501'
    );
  const { data, error } = await db.rpc(name, {
    ...input,
    p_account: actor.accountId,
    p_actor: actor.userId,
  });
  if (error) throw new OperationalError(error.message, error.code);
  return data as T;
}
export function manageSupply(
  db: SupabaseClient,
  actor: AccountAuthorization,
  key: string,
  operation: string,
  input: Record<string, unknown>
) {
  return supplyRpc(db, actor, 'whatsmedi_supply_manage', {
    p_key: key,
    p_operation: operation,
    p_input: input,
  });
}
export function providerInbox(
  db: SupabaseClient,
  actor: AccountAuthorization,
  providerId: string
) {
  return supplyRpc<ProviderRequest[]>(db, actor, 'whatsmedi_provider_inbox', {
    p_provider: providerId,
  });
}
export function providerDecision(
  db: SupabaseClient,
  actor: AccountAuthorization,
  input: {
    requestId: string;
    key: string;
    version: number;
    state: ProviderState;
    evidence: string;
  }
) {
  return supplyRpc(db, actor, 'whatsmedi_provider_decide', {
    p_request: input.requestId,
    p_key: input.key,
    p_version: input.version,
    p_state: input.state,
    p_evidence: input.evidence,
  });
}

/**
 * Additive provider action authority.  The RPC, not browser input, checks the
 * provider owner, request tenant, consent, version, idempotency and state
 * transition.  Payload is intentionally constrained by the RPC to the named
 * action's exact schema.
 */
export function providerRequestAction(
  db: SupabaseClient,
  actor: AccountAuthorization,
  input: {
    requestId: string;
    key: string;
    version: number;
    action: ProviderRequestAction;
    evidence: string;
    payload?: Record<string, string>;
  }
) {
  // The wrapper resolves request → slot → service → independently reviewed
  // binding → verified activation profile inside PostgreSQL. No browser or
  // application-supplied provider type is part of this authority boundary.
  return supplyRpc(db, actor, 'whatsmedi_provider_category_request_action', {
    p_request: input.requestId,
    p_key: input.key,
    p_version: input.version,
    p_action: input.action,
    p_evidence: input.evidence,
    p_payload: input.payload ?? {},
  });
}

/** Server-derived seeker reply to one durable clarification interaction. */
export function seekerClarificationReply(
  db: SupabaseClient,
  actor: AccountAuthorization,
  input: {
    requestId: string;
    key: string;
    version: number;
    clarificationId: string;
    reply: string;
  }
) {
  return supplyRpc(db, actor, 'whatsmedi_seeker_reply_to_provider_clarification', {
    p_request: input.requestId,
    p_key: input.key,
    p_version: input.version,
    p_clarification_event: input.clarificationId,
    p_reply: input.reply,
  });
}
