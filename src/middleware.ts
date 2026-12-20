import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { pharmacyHostPath } from '@/whatsmedi/pharmacy/host-routing'
import { assertIndependentRuntime } from '@/lib/independent-runtime'
import { loginDestination } from '@/lib/auth/login-destination'

export async function middleware(request: NextRequest) {
  // The independent platform must never boot with a legacy WACRM origin,
  // API key, or callback configured. Fail closed before auth, rewrites, or
  // route handlers can turn that configuration into a runtime dependency.
  try {
    assertIndependentRuntime()
  } catch {
    return NextResponse.json(
      { error: 'Independent WhatsMedi runtime is unavailable.' },
      { status: 503 }
    )
  }
  const hostname = request.nextUrl.hostname.toLowerCase()
  if (/wacrm|railway\.app/i.test(hostname)) {
    return NextResponse.json(
      { error: 'This independent WhatsMedi application is not hosted on a legacy origin.' },
      { status: 410 }
    )
  }
  if ((hostname === 'medcaregpt.health' || hostname === 'www.medcaregpt.health') && request.nextUrl.pathname === '/') {
    const aiUrl = request.nextUrl.clone()
    aiUrl.pathname = '/medcaregpt'
    return NextResponse.rewrite(aiUrl)
  }

  // The private synthetic workspace owns its session and CSRF boundary. In an
  // isolated local preview it must remain usable even when Supabase is not
  // configured; never bypass Supabase for normal routes or non-development
  // environments.
  const syntheticPreviewOnly =
    process.env.NODE_ENV === 'development' &&
    process.env.WHATSMEDI_PRIVATE_SYNTHETIC_WORKSPACE === '1' &&
    !process.env.NEXT_PUBLIC_SUPABASE_URL &&
    !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY &&
    (request.nextUrl.pathname === '/whatsmedi-ai' ||
      request.nextUrl.pathname.startsWith('/api/private-workspace'));
  if (syntheticPreviewOnly) return NextResponse.next({ request });

  // Public WhatsMedi pages remain renderable when development auth is not
  // configured. Protected routes fail closed below instead of crashing the
  // entire site while constructing a Supabase client with empty settings.
  const hasAuthConfig = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );
  const protectedRoute =
    request.nextUrl.pathname.startsWith('/api/') ||
    ['/dashboard', '/inbox', '/contacts', '/pipelines', '/broadcasts', '/automations', '/settings', '/pharmacy'].some(
      (path) => request.nextUrl.pathname === path || request.nextUrl.pathname.startsWith(`${path}/`)
    ) || request.nextUrl.pathname === '/provider' || request.nextUrl.pathname.startsWith('/provider/')
    ;
  if (!hasAuthConfig) {
    return protectedRoute
      ? NextResponse.json({ error: 'Development authentication is unavailable.' }, { status: 503 })
      : NextResponse.next({ request });
  }

  let supabaseResponse = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) => request.cookies.set(name, value))
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  const { data: { user } } = await supabase.auth.getUser()

  // getUser() transparently refreshes an expired access token, which
  // ROTATES the refresh token and writes the new cookies onto
  // `supabaseResponse` via setAll() above. Any response we return in
  // place of `supabaseResponse` (every redirect / JSON branch below)
  // is a fresh object that does NOT carry those Set-Cookie headers, so
  // the rotated token never reaches the browser. The next request then
  // replays the old, now-consumed refresh token, the refresh fails, and
  // the session wedges — the user gets a broken reload after idling and
  // can only recover by manually clearing cookies (issue #288). Copy the
  // refreshed cookies onto whatever response we hand back to fix that.
  const withRefreshedCookies = <T extends NextResponse>(response: T): T => {
    supabaseResponse.cookies.getAll().forEach((cookie) => {
      response.cookies.set(cookie)
    })
    return response
  }

  // Auth pages - redirect to dashboard if already logged in.
  // Exception: when an invite token is in the query string we
  // send the already-signed-in user to /join/<token> instead so
  // they can accept the invitation in one click. Without this,
  // a forwarded invite link to someone who's already signed in
  // would silently drop them on /dashboard.
  if (user && (
    request.nextUrl.pathname === '/login' ||
    request.nextUrl.pathname === '/signup' ||
    request.nextUrl.pathname === '/forgot-password'
  )) {
    const url = request.nextUrl.clone()
    const inviteToken = request.nextUrl.searchParams.get('invite')
    if (
      inviteToken &&
      (request.nextUrl.pathname === '/login' ||
        request.nextUrl.pathname === '/signup')
    ) {
      url.pathname = `/join/${encodeURIComponent(inviteToken)}`
      url.search = ''
    } else {
      const role = request.nextUrl.searchParams.get('role')
      const next = request.nextUrl.searchParams.get('next') ?? (role === 'provider' ? '/provider' : role === 'developer' ? '/ai-platform' : null)
      const destination = new URL(loginDestination(next, null), request.url)
      url.pathname = destination.pathname
      url.search = destination.search
    }
    return withRefreshedCookies(NextResponse.redirect(url))
  }

  // Protected pages - redirect to login if not authenticated
  const protectedPaths = ['/dashboard', '/inbox', '/contacts', '/pipelines', '/broadcasts', '/automations', '/settings', '/pharmacy']
  if (!user && protectedPaths.some(path => request.nextUrl.pathname.startsWith(path))) {
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    url.search = ''
    url.searchParams.set('next', loginDestination(request.nextUrl.pathname, null))
    return withRefreshedCookies(NextResponse.redirect(url))
  }

  // API routes that need auth (not webhooks)
  if (!user && request.nextUrl.pathname.startsWith('/api/whatsapp/') &&
      !request.nextUrl.pathname.includes('/webhook')) {
    return withRefreshedCookies(
      NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    )
  }

  const pharmacyPath = pharmacyHostPath(request.nextUrl.hostname, request.nextUrl.pathname)
  if (pharmacyPath) {
    const pharmacyUrl = request.nextUrl.clone()
    pharmacyUrl.pathname = pharmacyPath
    return withRefreshedCookies(NextResponse.rewrite(pharmacyUrl))
  }

  return supabaseResponse
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
