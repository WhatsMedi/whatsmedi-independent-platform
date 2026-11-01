import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { createClient } from '@/lib/supabase/server'
import { getPasswordRecoveryBaseUrl } from '@/lib/auth/password-recovery'
import { isValidPasswordRecoveryMarker } from '@/lib/auth/password-recovery-marker'

const RECOVERY_COOKIE = 'whatsmedi-password-recovery'
const RECOVERY_COOKIE_PATH = '/api/auth/password-reset'

function configuredOrigin(request: Request): string | null {
  try {
    return getPasswordRecoveryBaseUrl(new URL(request.url).origin, {
      nodeEnv: process.env.NODE_ENV,
      siteUrl: process.env.NEXT_PUBLIC_SITE_URL,
    })
  } catch {
    return null
  }
}

async function hasRecoverySession(request: Request, requireSameOrigin: boolean) {
  const cookieStore = await cookies()
  if (!isValidPasswordRecoveryMarker(cookieStore.get(RECOVERY_COOKIE)?.value)) return false
  if (requireSameOrigin) {
    const origin = request.headers.get('origin')
    const expectedOrigin = configuredOrigin(request)
    if (!expectedOrigin || !origin || origin !== expectedOrigin) return false
  }
  const supabase = await createClient()
  const { data, error } = await supabase.auth.getUser()
  return !error && Boolean(data.user)
}

export async function GET(request: Request) {
  if (!(await hasRecoverySession(request, false))) {
    return NextResponse.json({ ready: false, error: 'Recovery link expired or unavailable.' }, { status: 401 })
  }
  return NextResponse.json({ ready: true })
}

export async function POST(request: Request) {
  if (!(await hasRecoverySession(request, true))) {
    return NextResponse.json({ error: 'Recovery link expired or unavailable. Request a new link.' }, { status: 401 })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Enter a valid new password.' }, { status: 400 })
  }
  const password = (body as { password?: unknown } | null)?.password
  if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
    return NextResponse.json({ error: 'Password must be between 8 and 128 characters.' }, { status: 400 })
  }

  const supabase = await createClient()
  const { error } = await supabase.auth.updateUser({ password })
  if (error) {
    return NextResponse.json({ error: 'Password could not be updated. Request a new reset link if it has expired.' }, { status: 400 })
  }

  const response = NextResponse.json({ success: true })
  response.cookies.set(RECOVERY_COOKIE, '', { path: RECOVERY_COOKIE_PATH, maxAge: 0 })
  return response
}
