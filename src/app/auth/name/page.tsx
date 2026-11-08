import { WHATSMEDI_BRAND_ASSETS } from '@/whatsmedi/website/brand-assets';
import { redirect } from 'next/navigation'
import Image from 'next/image'
import { createClient } from '@/lib/supabase/server'
import { displayName } from '@/lib/auth/social'
import { loginDestination } from '@/lib/auth/login-destination'
import { NameForm } from './name-form'
export default async function CompleteName({searchParams}:{searchParams:Promise<{next?:string;invite?:string}>}) {
  const params=await searchParams
  const query=new URLSearchParams()
  if(params.invite)query.set('invite',params.invite);else query.set('next',loginDestination(params.next??null,null))
  const client=await createClient();const {data,error}=await client.auth.getUser()
  if(error||!data.user)redirect(`/login?${query.toString()}`)
  const profile=await client.from('profiles').select('full_name').eq('user_id',data.user.id).maybeSingle()
  if(profile.data&&displayName(profile.data.full_name))redirect(loginDestination(params.next??null,params.invite??null))
  return <main className="flex min-h-dvh flex-col items-center justify-center bg-[#fcfefd] px-5 text-slate-950"><Image src={WHATSMEDI_BRAND_ASSETS.master} alt="WhatsMedi — Healthcare on WhatsApp" width={1380} height={893} className="h-auto w-48"/><section className="mt-8 w-full max-w-md rounded-2xl border bg-white p-6"><h1 className="text-2xl font-semibold">What should we call you?</h1><p className="mt-3 text-sm leading-6 text-slate-600">Your identity is verified. We only need your name to finish your profile.</p><NameForm query={query.toString()}/></section></main>
}
