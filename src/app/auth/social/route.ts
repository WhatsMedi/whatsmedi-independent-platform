import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getPasswordRecoveryBaseUrl } from '@/lib/auth/password-recovery'
import { loginDestination } from '@/lib/auth/login-destination'
import { displayName } from '@/lib/auth/social'
export const dynamic = 'force-dynamic'
export async function GET(request: Request) {
  const url=new URL(request.url)
  let base:string
  const headers={'Cache-Control':'no-store','Referrer-Policy':'no-referrer'}
  try {base=getPasswordRecoveryBaseUrl(url.origin,{nodeEnv:process.env.NODE_ENV,siteUrl:process.env.NEXT_PUBLIC_SITE_URL})}
  catch {return NextResponse.json({error:'Sign-in unavailable'},{status:503,headers})}
  const next=url.searchParams.get('next'),invite=url.searchParams.get('invite')
  const failure=()=>{const target=new URL('/login',base);target.searchParams.set('error','social_failed');if(invite)target.searchParams.set('invite',invite);else target.searchParams.set('next',loginDestination(next,null));return NextResponse.redirect(target,{headers})}
  if(url.searchParams.has('error')||!url.searchParams.get('code')||url.searchParams.has('token_hash'))return failure()
  try {
    const client=await createClient()
    const exchanged=await client.auth.exchangeCodeForSession(url.searchParams.get('code')!)
    if(exchanged.error)return failure()
    const {data,error}=await client.auth.getUser()
    if(error||!data.user)return failure()
    const profile=await client.from('profiles').select('full_name').eq('user_id',data.user.id).maybeSingle()
    if(profile.error||!profile.data)return failure()
    if(!displayName(profile.data.full_name)) {
      const target=new URL('/auth/name',base)
      if(invite)target.searchParams.set('invite',invite);else target.searchParams.set('next',loginDestination(next,null))
      return NextResponse.redirect(target,{headers})
    }
    return NextResponse.redirect(new URL(loginDestination(next,invite),base),{headers})
  } catch{return failure()}
}
