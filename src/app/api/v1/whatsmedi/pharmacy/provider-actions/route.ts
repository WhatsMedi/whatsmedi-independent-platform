import { checkBodyAccount, operationError, requireOperator } from '@/whatsmedi/operations/auth';
import { BridgeError, requireSameOrigin, rpc } from '@/whatsmedi/pharmacy-bridge/authority';
import {
  idempotencyEventId,
  parseProviderTransactionAction,
  transactionFingerprint,
} from '@/whatsmedi/pharmacy-bridge/transaction-actions';
export const runtime = 'nodejs';
export async function GET(request: Request) {
  try {
    const actor = await requireOperator(request, false);
    const requests = await rpc(actor.db, 'wm_bridge_provider_inbox', {
      p_account: actor.authorization.accountId,
      p_actor: actor.authorization.userId,
    });
    if (!Array.isArray(requests)) throw new BridgeError('inbox_unavailable', 503);
    const visible = [];
    for (const row of requests) {
      const { data: b, error } = await actor.db
        .from('wm_bridge_bindings')
        .select('id,review_credential_reference')
        .eq('id', row.bindingId)
        .eq('account_id', actor.authorization.accountId)
        .eq('active', true)
        .eq('review_user_id', actor.authorization.userId)
        .gt('review_expires_at', new Date().toISOString())
        .maybeSingle();
      if (error) throw new BridgeError('inbox_unavailable', 503);
      if (!b) continue;
      const review = await actor.db
        .from('wm_bridge_reviews')
        .select('request_id')
        .eq('binding_id', b.id)
        .eq('request_id', row.requestId)
        .eq('reviewer_id', actor.authorization.userId)
        .eq('credential_reference', b.review_credential_reference)
        .maybeSingle();
      if (review.error) throw new BridgeError('inbox_unavailable', 503);
      const detail = await actor.db
        .from('wm_bridge_requests')
        .select('payment_state,fulfilment_stage,exception_state')
        .eq('id', row.requestId)
        .eq('account_id', actor.authorization.accountId)
        .eq('binding_id', b.id)
        .maybeSingle();
      visible.push({
        ...row,
        reviewed: !!review.data,
        paymentState: detail.data?.payment_state ?? 'UNAVAILABLE',
        fulfilmentStage: detail.data?.fulfilment_stage ?? null,
        exception: detail.data?.exception_state ?? null,
      });
    }
    return Response.json(
      { requests: visible, paymentState: 'EXTERNAL_CONFIRMATION_REQUIRED' },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    if (error instanceof BridgeError)
      return Response.json(
        { ok: false, error: error.message },
        { status: error.status, headers: { 'Cache-Control': 'no-store' } }
      );
    return operationError(error);
  }
}
export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    const actor = await requireOperator(request);
    const body = await request.json();
    checkBodyAccount(body, actor.authorization.accountId);
    const command = parseProviderTransactionAction(body),
      key = request.headers.get('idempotency-key'),
      eventId = idempotencyEventId(key),
      fingerprint = transactionFingerprint(command, key),
      common = {
        p_account: actor.authorization.accountId,
        p_actor: actor.authorization.userId,
        p_request: command.requestId,
        p_event_id: eventId,
        p_fingerprint: fingerprint,
      };
    let result: unknown;
    if (command.action === 'quote')
      result = await rpc(actor.db, 'wm_bridge_provider_action', {
        ...common,
        p_action: 'QUOTED',
        p_quote: command.quote,
      });
    else
      result = await rpc(actor.db, 'wm_bridge_record_order_action', {
        ...common,
        p_command: command,
      });
    return Response.json({ ok: true, result }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    if (error instanceof BridgeError)
      return Response.json(
        { ok: false, error: error.message },
        { status: error.status, headers: { 'Cache-Control': 'no-store' } }
      );
    return operationError(error);
  }
}
