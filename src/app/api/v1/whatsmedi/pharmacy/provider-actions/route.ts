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
    return Response.json({ requests, paymentState: 'EXTERNAL_CONFIRMATION_REQUIRED' }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    if (error instanceof BridgeError)
      return Response.json(
        { ok: false, error: error.code },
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
    const command = parseProviderTransactionAction(body);
    const eventId = idempotencyEventId(request.headers.get('idempotency-key'));
    const result = await rpc(actor.db, 'wm_bridge_provider_action', {
      p_account: actor.authorization.accountId,
      p_actor: actor.authorization.userId,
      p_request: command.requestId,
      p_action: command.action === 'quote' ? 'QUOTED' : command.action === 'fulfilment' ? 'FULFILMENT' : 'EXCEPTION',
      p_quote: command.action === 'quote' ? command.quote : {},
      p_event_id: eventId,
      p_fingerprint: transactionFingerprint(command),
    });
    return Response.json({ ...result, externalPaymentRequired: true }, { status: 202, headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    if (error instanceof BridgeError)
      return Response.json(
        { ok: false, error: error.code },
        { status: error.status, headers: { 'Cache-Control': 'no-store' } }
      );
    return operationError(error);
  }
}
