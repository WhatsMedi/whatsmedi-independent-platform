import { BridgeError, principal, rpc } from '@/whatsmedi/pharmacy-bridge/authority'

export const runtime = 'nodejs'

/** Authenticated seeker-owned order history; ownership is derived from auth.uid(). */
export async function GET() {
  try {
    const { db } = await principal()
    const orders = await rpc(db, 'wm_pharmacy_orders_read', {})
    return Response.json({ orders }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    const status = error instanceof BridgeError ? error.status : 503
    return Response.json({ ok: false, error: error instanceof BridgeError ? error.code : 'orders_unavailable' }, { status, headers: { 'Cache-Control': 'no-store' } })
  }
}
