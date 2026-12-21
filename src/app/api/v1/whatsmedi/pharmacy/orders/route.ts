import { orderHistory } from '@/whatsmedi/pharmacy-bridge/order-history';
import { BridgeError, principal } from '@/whatsmedi/pharmacy-bridge/authority';

export const runtime = 'nodejs';

/** Authenticated seeker-owned order history; ownership is derived from auth.uid(). */
export async function GET() {
  try {
    const orders = await orderHistory(await principal());
    return Response.json({ orders }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    const status = error instanceof BridgeError ? error.status : 503;
    return Response.json(
      { ok: false, error: error instanceof BridgeError ? error.code : 'orders_unavailable' },
      { status, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
