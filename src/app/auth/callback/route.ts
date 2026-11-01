import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createPasswordRecoveryMarker } from '@/lib/auth/password-recovery-marker'
import {
  getPasswordRecoveryBaseUrl,
  getPasswordRecoveryDestination,
} from '@/lib/auth/password-recovery'

const RECOVERY_COOKIE = 'whatsmedi-password-recovery'
const RECOVERY_COOKIE_PATH = '/api/auth/password-reset'

function destinationBase(request: Request): string | null {
  try {
    return getPasswordRecoveryBaseUrl(new URL(request.url).origin, {
      nodeEnv: process.env.NODE_ENV,
      siteUrl: process.env.NEXT_PUBLIC_SITE_URL,
    })
  } catch {
    return null
  }
}

function redirect(request: Request, outcome: 'expired' | 'invalid') {
  const base = destinationBase(request)
  if (!base) return NextResponse.json({ error: 'Password recovery is unavailable.' }, { status: 503 })
  const response = NextResponse.redirect(getPasswordRecoveryDestination(base, outcome))
  response.cookies.set(RECOVERY_COOKIE, '', { path: RECOVERY_COOKIE_PATH, maxAge: 0 })
  return response
}

export async function GET(request: Request) {
  const url = new URL(request.url)
  const authError = url.searchParams.get('error')
  const errorCode = url.searchParams.get('error_code')
  if (authError || errorCode) {
    return redirect(request, errorCode === 'otp_expired' || authError === 'access_denied' ? 'expired' : 'invalid')
  }

  const supabase = await createClient()
  let error: unknown
  const code = url.searchParams.get('code')
  const tokenHash = url.searchParams.get('token_hash')
  if (code) {
    ({ error } = await supabase.auth.exchangeCodeForSession(code))
  } else if (tokenHash && url.searchParams.get('type') === 'recovery') {
    ({ error } = await supabase.auth.verifyOtp({ type: 'recovery', token_hash: tokenHash }))
  } else {
    return redirect(request, 'invalid')
  }
  if (error) return redirect(request, 'invalid')

  const base = destinationBase(request)
  if (!base) return NextResponse.json({ error: 'Password recovery is unavailable.' }, { status: 503 })
  const response = NextResponse.redirect(getPasswordRecoveryDestination(base, 'reset'))
  response.cookies.set(RECOVERY_COOKIE, createPasswordRecoveryMarker(), {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: RECOVERY_COOKIE_PATH,
    maxAge: 10 * 60,
  })
  return response
}
