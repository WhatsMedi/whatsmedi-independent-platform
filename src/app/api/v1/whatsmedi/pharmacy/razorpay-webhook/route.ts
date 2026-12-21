import { createHmac, timingSafeEqual } from 'node:crypto';
import { supabaseAdmin } from '@/lib/automations/admin-client';
import { readBounded, isUuid } from '@/whatsmedi/pharmacy-bridge/authority';
export const runtime = 'nodejs';
export async function POST(request: Request) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET,
    key = process.env.RAZORPAY_KEY_ID,
    binding = process.env.WHATSMEDI_RAZORPAY_BINDING;
  const reject = (status: number) => new Response(null, { status });
  if (!secret || !key || !isUuid(binding) || process.env.WHATSMEDI_RAZORPAY !== 'enabled')
    return reject(503);
  try {
    const signature = request.headers.get('x-razorpay-signature') ?? '';
    if (!/^[0-9a-f]{64}$/i.test(signature)) return reject(403);
    const raw = Buffer.from(await readBounded(request, 256 * 1024));
    if (
      !timingSafeEqual(
        createHmac('sha256', secret).update(raw).digest(),
        Buffer.from(signature, 'hex')
      )
    )
      return reject(403);
    const body = JSON.parse(raw.toString('utf8'));
    if (body.event !== 'payment.captured') return reject(204);
    const payment = body.payload?.payment?.entity;
    if (!payment?.order_id) return reject(204);
    if (
      payment.currency !== 'INR' ||
      payment.captured !== true ||
      payment.status !== 'captured' ||
      payment.amount_refunded !== 0 ||
      !Number.isSafeInteger(payment.amount) ||
      !/^pay_[A-Za-z0-9]+$/.test(payment.id) ||
      !/^order_[A-Za-z0-9]+$/.test(payment.order_id)
    )
      return reject(400);
    const { error } = await supabaseAdmin().rpc('wm_checkout_notification', {
      p_merchant: key,
      p_binding: binding,
      p_order: payment.order_id,
      p_payment: payment.id,
      p_amount: payment.amount,
    });
    return reject(error ? 503 : 204);
  } catch {
    return reject(503);
  }
}
