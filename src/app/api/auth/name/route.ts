import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { displayName } from '@/lib/auth/social'
import { loginDestination } from '@/lib/auth/login-destination'
export async function POST(request: Request) {
  const headers={'Cache-Control':'no-store'}
  if(request.headers.get('origin')!==new URL(request.url).origin)return NextResponse.json({error:'Same-origin request required'},{status:403,headers})
  try {
    const client=await createClient();const {data,error}=await client.auth.getUser()
    if(error||!data.user)return NextResponse.json({error:'Sign in first'},{status:401,headers})
    const body=await request.json()
    const name=displayName(body?.name)
    if(!name||Object.keys(body).some(key=>key!=='name'))return NextResponse.json({error:'Enter your name only, up to 120 characters'},{status:400,headers})
    const saved=await client.from('profiles').update({full_name:name}).eq('user_id',data.user.id).select('full_name').single()
    if(saved.error||!saved.data)return NextResponse.json({error:'Your name could not be saved. Retry.'},{status:503,headers})
    const url=new URL(request.url)
    return NextResponse.json({destination:loginDestination(url.searchParams.get('next'),url.searchParams.get('invite'))},{headers})
  }catch{return NextResponse.json({error:'Your name could not be saved. Retry.'},{status:400,headers})}
}
