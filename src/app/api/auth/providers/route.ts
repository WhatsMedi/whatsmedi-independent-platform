import { NextResponse } from 'next/server'
export const dynamic = 'force-dynamic'
export async function GET() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  const unavailable = () => NextResponse.json({ error: 'Sign-in availability could not be checked' }, {status:503,headers:{'Cache-Control':'no-store'}})
  if (!url || !key) return unavailable()
  try {
    const result = await fetch(`${url.replace(/\/$/,'')}/auth/v1/settings`, { headers: { apikey: key }, cache: 'no-store', signal: AbortSignal.timeout(8000) })
    if (!result.ok) return unavailable()
    const settings = await result.json()
    return NextResponse.json({ google:settings.external?.google === true,facebook:settings.external?.facebook === true,whatsapp:false }, {headers:{'Cache-Control':'no-store'}})
  } catch { return unavailable() }
}
