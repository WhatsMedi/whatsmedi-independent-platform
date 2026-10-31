import { BridgeError, principal, requireSameOrigin, rpc } from '@/whatsmedi/pharmacy-bridge/authority';
import {
  idempotencyEventId,
  parseCustomerQuoteAcceptance,
  transactionFingerprint,
} from '@/whatsmedi/pharmacy-bridge/transaction-actions';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    const { p, db } = await principal();
    const body = await request.json();
    if ((body.accountId && body.accountId !== p.accountId) || (body.customerId && body.customerId !== p.customerId))
      throw new BridgeError('identity_scope_denied');
    const command = parseCustomerQuoteAcceptance(body);
    const eventId = idempotencyEventId(request.headers.get('idempotency-key'));
    const result = await rpc(db, 'wm_bridge_customer_accept_quote', {
      p_account: p.accountId,
      p_customer: p.customerId,
      p_person: p.personId,
      p_binding: command.bindingId,
      p_request: command.requestId,
      p_reference: command.reference,
      p_version: command.version,
      p_event_id: eventId,
      p_fingerprint: transactionFingerprint(command),
    });
    return Response.json({ ...result, externalPaymentRequired: true }, { status: 202, headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    const status = error instanceof BridgeError ? error.status : 503;
    return Response.json({ ok: false, error: error instanceof BridgeError ? error.code : 'transaction_unavailable' }, { status, headers: { 'Cache-Control': 'no-store' } });
  }
}
