import { BridgeError, principal, rpc } from '@/whatsmedi/pharmacy-bridge/authority';

export const runtime = 'nodejs';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ requestId: string }> }
) {
  try {
    const { requestId } = await params;
    const { p, db } = await principal();
    const result = await rpc(db, 'wm_bridge_customer_read', {
      p_account: p.accountId,
      p_customer: p.customerId,
      p_person: p.personId,
      p_request: requestId,
    });
    if (result?.request?.id === requestId) {
      const detail = await db
        .from('wm_bridge_requests')
        .select('binding_id,payment_state,fulfilment_stage,exception_state')
        .eq('id', requestId)
        .eq('account_id', p.accountId)
        .eq('customer_id', p.customerId)
        .eq('person_id', p.personId)
        .maybeSingle();
      result.onlinePayment =
        !!detail.data &&
        !detail.data.exception_state &&
        process.env.WHATSMEDI_RAZORPAY === 'enabled' &&
        !!process.env.RAZORPAY_KEY_ID &&
        !!process.env.RAZORPAY_KEY_SECRET &&
        !!process.env.RAZORPAY_WEBHOOK_SECRET &&
        detail.data.binding_id === process.env.WHATSMEDI_RAZORPAY_BINDING;
      result.paymentState = detail.data?.payment_state ?? 'UNAVAILABLE';
      result.fulfilmentStage = detail.data?.fulfilment_stage ?? null;
    }
    return Response.json(result, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    const status = error instanceof BridgeError ? error.status : 503;
    return Response.json(
      { ok: false, error: error instanceof BridgeError ? error.code : 'request_unavailable' },
      { status, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
