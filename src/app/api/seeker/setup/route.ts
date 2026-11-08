import { NextResponse } from 'next/server'
import { getCurrentAccount, toErrorResponse } from '@/lib/auth/account'
import { supabaseAdmin } from '@/lib/flows/admin-client'

export const dynamic = 'force-dynamic'
const consentVersion = 'whatsmedi-personal-continuity-v1'

/** Explicit first-use self setup. Actor/account come only from the session. */
export async function POST(request: Request) {
  const headers = { 'Cache-Control': 'no-store' }
  try {
    if (request.headers.get('origin') !== new URL(request.url).origin) {
      return NextResponse.json({ error: 'Same-origin request required' }, { status: 403, headers })
    }
    const account = await getCurrentAccount()
    const body: unknown = await request.json()
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return NextResponse.json({ error: 'Explicit consent required' }, { status: 400, headers })
    }
    const input = body as Record<string, unknown>
    const key = request.headers.get('idempotency-key')
    if (Object.keys(input).some(k => !['consent', 'consentVersion'].includes(k)) || input.consent !== true || input.consentVersion !== consentVersion || !key || !/^[A-Za-z0-9_-]{8,160}$/.test(key)) {
      return NextResponse.json({ error: 'Valid consent and request key required' }, { status: 400, headers })
    }
    const { error } = await supabaseAdmin().rpc('whatsmedi_seeker_person_provision_self', {
      p_account: account.accountId, p_actor: account.userId, p_key: key,
      p_purpose: 'care_coordination', p_consent_version: consentVersion,
    })
    if (error) {
      return NextResponse.json({ error: 'Personal continuity setup could not complete. Existing access restrictions have not been changed.' }, { status: error.code === '42501' ? 403 : error.code === '23505' ? 409 : 503, headers })
    }
    return NextResponse.json({ ready: true }, { headers })
  } catch (error) {
    if (error instanceof SyntaxError) return NextResponse.json({ error: 'Invalid request' }, { status: 400, headers })
    const response = toErrorResponse(error)
    response.headers.set('Cache-Control', 'no-store')
    return response
  }
}
