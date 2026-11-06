import { BridgeError, principal, rpc } from '@/whatsmedi/pharmacy-bridge/authority'

export const runtime = 'nodejs'

export async function GET(_request: Request, { params }: { params: Promise<{ requestId: string }> }) {
  try {
    const { requestId } = await params
    const { p, db } = await principal()
    const result = await rpc(db, 'wm_bridge_customer_read', { p_account: p.accountId, p_customer: p.customerId, p_person: p.personId, p_request: requestId })
    return Response.json(result, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    const status = error instanceof BridgeError ? error.status : 503
    return Response.json({ ok: false, error: error instanceof BridgeError ? error.code : 'request_unavailable' }, { status, headers: { 'Cache-Control': 'no-store' } })
  }
}
