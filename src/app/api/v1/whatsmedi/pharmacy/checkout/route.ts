import {
  principal,
  requireSameOrigin,
  rpc,
  isUuid,
  failure,
  BridgeError,
} from '@/whatsmedi/pharmacy-bridge/authority';
import { checkRateLimit, rateLimitResponse } from '@/lib/rate-limit';
export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    const { p, db } = await principal();
    const { requestId, amount, action } = await request.json();
    if (
      !isUuid(requestId) ||
      !Number.isSafeInteger(amount) ||
      amount < 100 ||
      !['start', 'status'].includes(action)
    )
      throw new BridgeError('invalid_checkout', 400);
    const key = process.env.RAZORPAY_KEY_ID,
      secret = process.env.RAZORPAY_KEY_SECRET,
      binding = process.env.WHATSMEDI_RAZORPAY_BINDING;
    if (
      !key ||
      !secret ||
      !process.env.RAZORPAY_WEBHOOK_SECRET ||
      !isUuid(binding) ||
      process.env.WHATSMEDI_RAZORPAY !== 'enabled'
    )
      throw new BridgeError('checkout_disabled', 503);
    const quota = await checkRateLimit('checkout:' + p.accountId + ':' + p.customerId, {
      limit: 12,
      windowMs: 60000,
    });
    if (!quota.success) return rateLimitResponse(quota);
    const step = (op: string, order?: string, payment?: string) =>
      rpc(db, 'wm_checkout_step', {
        p_account: p.accountId,
        p_customer: p.customerId,
        p_person: p.personId,
        p_binding: binding,
        p_request: requestId,
        p_merchant: key,
        p_amount: amount,
        p_action: op,
        p_order: order ?? null,
        p_payment: payment ?? null,
      });
    const send = (body: unknown) =>
      Response.json(body, { headers: { 'Cache-Control': 'private, no-store' } });
    async function gateway(path: string, body?: object) {
      const res = await fetch('https://api.razorpay.com/v1/orders' + path, {
        method: body ? 'POST' : 'GET',
        headers: {
          Authorization: 'Basic ' + Buffer.from(key + ':' + secret).toString('base64'),
          'Content-Type': 'application/json',
        },
        body: body ? JSON.stringify(body) : undefined,
        cache: 'no-store',
        redirect: 'error',
        signal: AbortSignal.timeout(10000),
      });
      if (!res.ok) throw new BridgeError('payment_unavailable', 503);
      return res.json();
    }
    let state = await step(action);
    if (state.paid) return send({ paid: true });
    if (state.fresh) {
      const order = await gateway('', {
        amount,
        currency: 'INR',
        receipt: state.receipt,
        partial_payment: false,
      });
      if (
        order.amount !== amount ||
        order.currency !== 'INR' ||
        order.receipt !== state.receipt ||
        !/^order_[A-Za-z0-9]+$/.test(order.id)
      )
        throw new BridgeError('order_mismatch');
      state = await step('bind', order.id, state.receipt);
    }
    if (!state.order) return send({ pending: !!state.receipt });
    if (!/^order_[A-Za-z0-9]+$/.test(state.order)) throw new BridgeError('invalid_order');
    const payments = await gateway('/' + state.order + '/payments');
    if (!Array.isArray(payments.items)) throw new BridgeError('payment_unavailable', 503);
    for (const payment of payments.items) {
      if (
        payment.order_id === state.order &&
        payment.status === 'captured' &&
        payment.captured === true &&
        payment.amount === amount &&
        payment.currency === 'INR' &&
        payment.amount_refunded === 0 &&
        /^pay_[A-Za-z0-9]+$/.test(payment.id)
      ) {
        const saved = await step('capture', state.order, payment.id);
        return send({ paid: saved.paid === true });
      }
    }
    if (payments.items.some((x: { status: string }) => x.status !== 'failed'))
      return send({ pending: true });
    return send(action === 'start' ? { order: state.order, key, amount } : { paid: false });
  } catch (e) {
    return failure(e);
  }
}
