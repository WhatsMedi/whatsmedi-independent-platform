'use client';

import { WHATSMEDI_BRAND_ASSETS } from '@/whatsmedi/website/brand-assets';

import { Suspense, useEffect, useRef, useState, type FormEvent } from 'react';
import { useSearchParams } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { loginDestination, signupDestination, isProviderLoginDestination } from '@/lib/auth/login-destination';
import { socialCallbackUrl, type SocialProvider } from '@/lib/auth/social';
import { buildWhatsAppHandoff } from '@/whatsmedi/messaging/whatsapp-handoff';

export default function LoginPage() {
  return <Suspense fallback={<main className="grid min-h-screen place-items-center bg-white text-slate-700" role="status">Loading WhatsMedi sign-in…</main>}><WhatsMediSignIn /></Suspense>;
}

function WhatsMediSignIn() {
  const params = useSearchParams();
  const invite = params.get('invite');
  const providerEntry = isProviderLoginDestination(params.get('next'));
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(params.get('error') === 'confirmation_invalid' ? 'This confirmation link could not be verified. Try signing in, or request a fresh confirmation email.' : params.get('error') === 'social_failed' ? 'Sign-in did not finish. Please try again.' : '');
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [providers, setProviders] = useState<{google:boolean;facebook:boolean}|null>(null);
  const [availabilityError, setAvailabilityError] = useState(false);
  const [availabilityAttempt, setAvailabilityAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController(); let current = true;
    const timer = setTimeout(() => controller.abort(), 10000);
    setAvailabilityError(false);
    fetch('/api/auth/providers', {cache:'no-store',signal:controller.signal}).then(async response => {
      if(!response.ok)throw new Error();const value=await response.json();
      if(typeof value.google!=='boolean'||typeof value.facebook!=='boolean')throw new Error();
      if(current)setProviders(value);
    }).catch(()=>{if(current)setAvailabilityError(true)}).finally(()=>clearTimeout(timer));
    return ()=>{current=false;clearTimeout(timer);controller.abort()};
  },[availabilityAttempt]);
  async function social(provider: SocialProvider) {
    if(lock.current||!providers?.[provider])return;lock.current=true;setBusy(true);setError('');
    try {
      const {data,error}=await createClient().auth.signInWithOAuth({provider,options:{redirectTo:socialCallbackUrl(window.location.origin,params.get('next'),invite)}});
      if(error||!data.url)throw error??new Error('No authentication destination');
    }catch{setError('Sign-in could not start. Please retry.');lock.current=false;setBusy(false)}
  }
  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current) return;
    lock.current = true;
    setBusy(true); setError('');
    try {
      const { error } = await createClient().auth.signInWithPassword({ email, password });
      if (error) { setError('We could not sign you in. Check your details and try again.'); return; }
      window.location.assign(loginDestination(params.get('next'), invite));
    } catch {
      setError('We could not reach sign-in. Your details have been kept; please try again.');
    } finally { lock.current=false; setBusy(false); }
  }
  const field = 'min-h-12 w-full rounded-xl border border-slate-300 bg-white px-4 text-slate-950 focus:outline-none focus:ring-2 focus:ring-teal-700';
  return <main className="flex min-h-screen flex-col items-center bg-[#fcfefd] px-5 py-10 text-slate-950">
    <Link href="/" aria-label="WhatsMedi home" className="rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"><Image src={WHATSMEDI_BRAND_ASSETS.master} alt="WhatsMedi — Healthcare on WhatsApp" width={1380} height={893} className="h-auto w-48" priority /></Link>
    <section aria-labelledby="sign-in-title" className="my-auto w-full max-w-md py-10">
      <h1 id="sign-in-title" className="text-center text-3xl font-semibold tracking-tight">{providerEntry ? 'Sign in to WhatsMedi One' : 'Welcome to WhatsMedi'}</h1>
      <p className="mt-3 text-center text-sm leading-6 text-slate-600">{invite ? 'Sign in to continue to your team invitation.' : providerEntry ? 'Your healthcare organisation, connected.' : 'Your personal health and healthcare companion.'}</p>
      <div className="mt-8 space-y-3" aria-label="Quick sign-in options">
        <p className="mb-4 text-center text-sm text-slate-600">Start your healthcare conversation on WhatsApp. For the web workspace, choose Google or Facebook. We ask for your name only if it is missing.</p>
        <a href={buildWhatsAppHandoff('general', 'Hi')} aria-describedby="whatsapp-login-status" className="flex min-h-12 w-full items-center justify-center rounded-xl bg-[#25D366] px-5 font-semibold text-slate-950 hover:bg-[#20c45e] focus-visible:ring-2 focus-visible:ring-teal-700">Start on WhatsApp</a>
        <p id="whatsapp-login-status" className="text-center text-xs text-slate-500">Chat with WhatsMedi on +91 70601 12112. Opens WhatsApp with a greeting for you to send; this does not sign you into the website.</p>
        {(['google','facebook'] as const).map(provider=><div key={provider}><button type="button" onClick={()=>social(provider)} disabled={busy||!providers?.[provider]} className="min-h-12 w-full rounded-xl border border-slate-300 bg-white px-5 font-semibold text-slate-950 focus-visible:ring-2 focus-visible:ring-teal-700 disabled:opacity-50">Continue with {provider==='google'?'Google':'Facebook'}</button><p className="mt-1 text-center text-xs text-slate-500">{providers?.[provider]?'':providers?'Provider connection pending.':'Checking availability…'}</p></div>)}
        {availabilityError&&<p role="alert" className="text-sm text-amber-800">Sign-in options could not be checked. <button onClick={()=>setAvailabilityAttempt(value=>value+1)} className="min-h-11 underline">Retry</button></p>}
      </div>
      {error && <p role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</p>}
      <details className="mt-7 rounded-xl border border-slate-200 bg-white p-4"><summary className="cursor-pointer py-2 text-sm font-semibold">Use email instead</summary>
      <form onSubmit={signIn} className="mt-4 space-y-5" aria-label="WhatsMedi email sign-in">
        <div><label htmlFor="email" className="mb-2 block text-sm font-medium">Email</label><input id="email" name="email" type="email" autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} required disabled={busy} className={field} /></div>
        <div><div className="mb-2 flex items-center justify-between gap-3"><label htmlFor="password" className="text-sm font-medium">Password</label><Link href="/forgot-password" className="rounded text-sm text-teal-800 underline underline-offset-4 focus-visible:ring-2 focus-visible:ring-teal-700">Forgot password?</Link></div><input id="password" name="password" type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} required disabled={busy} className={field} /></div>
        <button type="submit" disabled={busy} aria-busy={busy} className="min-h-12 w-full rounded-xl bg-slate-950 px-5 font-semibold text-white hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 focus-visible:ring-offset-2 disabled:opacity-60">{busy ? 'Signing in…' : 'Sign in to WhatsMedi'}</button>
      </form><p className="mt-5 text-center text-sm"><Link href={signupDestination(params.get('next'), invite)} className="font-semibold text-teal-800 underline">Create an email account instead</Link></p></details>

      <p className="mt-8 text-center text-xs leading-6 text-slate-500">Your sign-in verifies your identity. Health information is shared only with the required permissions.</p>
    </section>
    <footer className="flex gap-6 text-sm text-slate-600"><Link href="/trust" className="underline underline-offset-4">Privacy and trust</Link><Link href="/help" className="underline underline-offset-4">Help</Link></footer>
  </main>;
}
