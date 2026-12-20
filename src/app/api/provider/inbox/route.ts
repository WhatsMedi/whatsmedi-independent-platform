import { NextResponse } from 'next/server'
import { requireAuthorizedProvider } from '@/whatsmedi/provider-experience/page-auth'
import { resolveProviderExperience } from '@/whatsmedi/provider-experience/service'
import { countProviderInbox, readProviderInbox } from '@/whatsmedi/provider-experience/provider-inbox'

export async function GET() {
  try {
    const { db, authorization } = await requireAuthorizedProvider()
    const context = await resolveProviderExperience(db, authorization)
    if (!context.entitlements.digitalClinic || !context.permissions.includes('operations:read'))
      return NextResponse.json({ok:false,error:'provider_access_denied'}, {status:403})
    if (!context.providerId) {
      return NextResponse.json({ ok: false, error: 'provider_identity_required' }, { status: 403 })
    }
    const read = await readProviderInbox(db, authorization, context.providerId)
    return NextResponse.json({ ok: true, ...read, counts: countProviderInbox(read.items) }, { headers: { 'cache-control': 'no-store' } })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'provider_inbox_unavailable'
    const denied = /auth|permission|membership|forbidden|unauthorized/i.test(message)
    return NextResponse.json(
      { ok: false, error: denied ? 'provider_access_denied' : 'provider_inbox_unavailable' },
      { status: denied ? 403 : 503 },
    )
  }
}
