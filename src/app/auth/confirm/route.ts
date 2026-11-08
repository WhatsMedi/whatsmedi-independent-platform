import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { loginDestination } from '@/lib/auth/login-destination';
import { getPasswordRecoveryBaseUrl } from '@/lib/auth/password-recovery';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const url = new URL(request.url);
  const headers = { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' };
  let base: string;
  try {
    base = getPasswordRecoveryBaseUrl(url.origin, {
      nodeEnv: process.env.NODE_ENV, siteUrl: process.env.NEXT_PUBLIC_SITE_URL,
    });
  } catch {
    return NextResponse.json({ error: 'Confirmation unavailable.' }, { status: 503, headers });
  }
  const next = url.searchParams.get('next'), invite = url.searchParams.get('invite');
  const failure = () => {
    const target = new URL('/login', base);
    target.searchParams.set('error', 'confirmation_invalid');
    if (invite) target.searchParams.set('invite', invite);
    else target.searchParams.set('next', loginDestination(next, null));
    return NextResponse.redirect(target, { headers });
  };
  if (url.searchParams.has('error')) return failure();
  const code = url.searchParams.get('code'), tokenHash = url.searchParams.get('token_hash');
  const type = url.searchParams.get('type');
  if (tokenHash && type !== 'signup') return failure();
  if ((!code && !tokenHash) || (code && tokenHash)) return failure();
  try {
    const client = await createClient();
    const result = code
      ? await client.auth.exchangeCodeForSession(code)
      : await client.auth.verifyOtp({ token_hash: tokenHash!, type: 'signup' });
    if (result.error) return failure();
    const { data, error } = await client.auth.getUser();
    if (error || !data.user?.email_confirmed_at) return failure();
    return NextResponse.redirect(new URL(loginDestination(next, invite), base), { headers });
  } catch { return failure(); }
}
