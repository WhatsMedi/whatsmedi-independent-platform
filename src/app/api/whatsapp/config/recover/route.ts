import { NextResponse } from 'next/server'
import { requireRole, toErrorResponse } from '@/lib/auth/account'
import { createClient as createAdminClient } from '@supabase/supabase-js'
import { verifyPhoneNumber } from '@/lib/whatsapp/meta-api'
import { decryptWithActiveKey, encrypt } from '@/lib/whatsapp/encryption'
import { randomUUID } from 'node:crypto'

function supabaseAdmin() {
  return createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  )
}

/** Replace only credentials that are known to be undecryptable. */
export async function PATCH(request: Request) {
  try {
    const { accountId, userId } = await requireRole('admin')
    const body = await request.json()
    const accessToken = typeof body.access_token === 'string' ? body.access_token.trim() : ''
    const verifyToken = typeof body.verify_token === 'string' ? body.verify_token.trim() : ''
    if (!accessToken || !verifyToken || accessToken.length > 8192 || verifyToken.length > 1024) {
      return NextResponse.json({ error: 'A valid access token and webhook verify token are required.' }, { status: 400 })
    }

    const admin = supabaseAdmin()
    const { data: config, error: readError } = await admin
      .from('whatsapp_config')
      .select('id, phone_number_id, updated_at')
      .eq('account_id', accountId)
      .maybeSingle()
    if (readError) throw readError
    if (!config) return NextResponse.json({ error: 'WhatsApp configuration not found.' }, { status: 404 })

    // Validate the supplied Meta token before changing the row.
    const phoneInfo = await verifyPhoneNumber({ phoneNumberId: config.phone_number_id, accessToken })
    const encryptedAccessToken = encrypt(accessToken)
    const encryptedVerifyToken = encrypt(verifyToken)
    if (decryptWithActiveKey(encryptedAccessToken) !== accessToken || decryptWithActiveKey(encryptedVerifyToken) !== verifyToken) {
      return NextResponse.json({ error: 'Credential encryption verification failed.' }, { status: 500 })
    }

    // Compare-and-swap on the row version; only the two credential columns change.
    const { data: updated, error: updateError } = await admin
      .from('whatsapp_config')
      .update({ access_token: encryptedAccessToken, verify_token: encryptedVerifyToken, updated_at: new Date().toISOString() })
      .eq('id', config.id)
      .eq('account_id', accountId)
      .eq('updated_at', config.updated_at)
      .select('id')
      .maybeSingle()
    if (updateError) throw updateError
    if (!updated) return NextResponse.json({ error: 'Configuration changed concurrently; reload and retry.' }, { status: 409 })

    // Secret-free operational audit event. Never log request bodies or provider errors.
    console.info(JSON.stringify({
      event: 'whatsapp.credentials.replaced',
      account_id: accountId,
      config_id: config.id,
      actor_id: userId,
      fields: ['access_token', 'verify_token'],
      request_id: request.headers.get('x-request-id') || randomUUID(),
      occurred_at: new Date().toISOString(),
      encryption_verified: true,
      meta_access_token_verified: Boolean(phoneInfo),
    }))
    return NextResponse.json({ success: true, encryption_verified: true })
  } catch (error) {
    // Error text from the provider may contain request context; do not return or log it.
    if (error instanceof Error && (error.name === 'UnauthorizedError' || error.name === 'ForbiddenError')) {
      return toErrorResponse(error)
    }
    console.error('[whatsapp/config/recover] credential replacement failed')
    return NextResponse.json({ error: 'Credential replacement failed; no secrets were recorded.' }, { status: 500 })
  }
}
