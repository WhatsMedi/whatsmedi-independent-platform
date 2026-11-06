import { NextResponse } from 'next/server'
import { principal } from '@/whatsmedi/pharmacy-bridge/authority'

export const runtime = 'nodejs'

export async function GET(_request: Request, context: { params: Promise<{ requestId: string }> }) {
  try {
    const { requestId } = await context.params
    const { db } = await principal()
    const { data, error } = await db.rpc('wm_pharmacy_marketplace_options_read', { p_request: requestId })
    if (error) return NextResponse.json({ error: 'marketplace_options_unavailable' }, { status: 503 })
    return NextResponse.json({ requestId, options: data ?? [] }, { headers: { 'Cache-Control': 'no-store' } })
  } catch {
    return NextResponse.json({ error: 'request_denied' }, { status: 403 })
  }
}
