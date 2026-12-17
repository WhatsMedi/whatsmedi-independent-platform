'use client';
import { useMemo, useRef, useState } from 'react';
import type { EarlyAccessAudience } from '@/whatsmedi/early-access/contract';
import { pharmacySetupSignInHref } from '@/lib/auth/login-destination';

const details: Record<EarlyAccessAudience, { title: string; description: string }> = {
  seeker: { title: 'Early Access for seekers and families', description: 'Register interest in future WhatsMedi Health experiences.' },
  clinician: { title: 'Early Access for clinicians', description: 'Register interest in future professional assistance. Verification and activation are separate.' },
  provider_organization: { title: 'Early Access for provider organizations', description: 'Register organization interest. No workspace is created by this request.' },
  developer_partner: { title: 'Early Access for developers and partners', description: 'Register interest in future integration opportunities. No credentials are issued.' },
};
export function EarlyAccessForm({ audience, enabled, noticePath, pharmacyInterest = false }: { audience: EarlyAccessAudience; enabled: boolean; noticePath: string | null; pharmacyInterest?: boolean }) {
  const pharmacy = pharmacyInterest && audience === 'provider_organization';
  const detail = pharmacy ? { title: 'Join WhatsMedi Pharmacy Network™', description: 'Register interest in the Uttar Pradesh pharmacy pilot. This is an interest request only, not pharmacy verification, website activation or a compliance certificate. / उत्तर प्रदेश की फार्मेसियों के लिए प्रारंभिक पंजीकरण अनुरोध।' } : details[audience]; const [pending,setPending]=useState(false); const [message,setMessage]=useState<string>(); const [error,setError]=useState<string>();
  const inFlight = useRef(false);
  const attempt = useRef<{ body: string; key: string } | null>(null);
  const unavailable = !enabled || !noticePath;
  const required = useMemo(() => audience === 'clinician' || audience === 'provider_organization' || audience === 'developer_partner', [audience]);
  async function submit(form: HTMLFormElement) {
    if (unavailable || inFlight.current) return; inFlight.current = true; setPending(true); setError(undefined); setMessage(undefined);
    const values = new FormData(form); const body: Record<string, unknown> = { audience, fullName: values.get('fullName'), email: values.get('email'), privacyNoticeAcknowledged: values.get('privacyNoticeAcknowledged') === 'on', marketingOptIn: values.get('marketingOptIn') === 'on' };
    for (const name of ['organizationName','organizationType','professionalRole','contactRole','partnerType']) if (values.get(name)) body[name]=values.get(name);
    try {
      const serialized = JSON.stringify(body);
      if (attempt.current?.body !== serialized) attempt.current = {body: serialized, key: crypto.randomUUID().replaceAll('-','')};
      const response = await fetch('/api/v1/early-access/registrations', {method:'POST', headers:{'content-type':'application/json','idempotency-key':attempt.current.key}, body:serialized});
      const payload = await response.json();
      if (!response.ok) throw new Error(typeof payload.error === 'string' ? payload.error : 'Registration is unavailable.');
      if (payload.status !== 'received' || typeof payload.correlationId !== 'string' || !/^[0-9a-f-]{36}$/i.test(payload.correlationId)) throw new Error('Registration receipt could not be confirmed. Retry without changing your details.');
      setMessage('Interest request received. Reference: ' + payload.correlationId + '. Verification and activation are separate.');
      attempt.current = null;
      form.reset();
    } catch (e) { setError(e instanceof Error ? e.message : 'Registration is unavailable.'); }
    finally { inFlight.current = false; setPending(false); }
  }
  return <main className="mx-auto max-w-xl px-5 py-16"><p className="text-sm font-medium text-teal-700">WhatsMedi™ Early Access</p><h1 className="mt-2 text-3xl font-semibold">{detail.title}</h1><p className="mt-3 text-sm leading-6 text-slate-600">{detail.description}</p>{unavailable ? <section className="mt-8 rounded-xl border border-amber-300 bg-amber-50 p-5" aria-live="polite"><h2 className="font-semibold">Early Access registration is not open</h2><p className="mt-2 text-sm">Registration is unavailable until the privacy notice, secure storage and deployment configuration are approved. No information is submitted from this form.</p></section> : <form className="mt-8 grid gap-4" onSubmit={e=>{e.preventDefault(); void submit(e.currentTarget)}}><label>Full name<input required name="fullName" maxLength={120} className="mt-1 w-full rounded border p-2" /></label><label>Email<input required name="email" type="email" maxLength={254} className="mt-1 w-full rounded border p-2" /></label>{required&&<label>{pharmacy ? 'Pharmacy name / फार्मेसी का नाम' : 'Organization name'}<input required name="organizationName" maxLength={160} className="mt-1 w-full rounded border p-2" /></label>}{audience==='clinician'&&<label>Profession<input required name="professionalRole" maxLength={80} className="mt-1 w-full rounded border p-2" /></label>}{audience==='provider_organization'&&<>{pharmacy ? <label>Organization type<input readOnly name="organizationType" value="PHARMACY" className="mt-1 w-full rounded border p-2" /></label> : <label>Organization type<input required name="organizationType" maxLength={80} className="mt-1 w-full rounded border p-2" /></label>}<label>Contact role<input required name="contactRole" maxLength={80} className="mt-1 w-full rounded border p-2" /></label></>}{audience==='developer_partner'&&<label>Partner type<input required name="partnerType" maxLength={80} className="mt-1 w-full rounded border p-2" /></label>}<label className="flex gap-2"><input required name="privacyNoticeAcknowledged" type="checkbox" />I have read the <a href={noticePath ?? '#'} target="_blank" rel="noopener noreferrer" className="underline">Early Access privacy notice</a> and acknowledge the necessary processing of my registration details.</label><label className="flex gap-2"><input name="marketingOptIn" type="checkbox" />I would like optional product updates.</label>{error&&<p role="alert" className="text-red-700">{error}</p>}{message&&<div><p role="status" className="text-teal-700">{message}</p>{pharmacy&&<div className="mt-3"><a className="font-semibold text-teal-800 underline" href={pharmacySetupSignInHref()}>Continue to existing private provider setup</a><p className="mt-1 text-xs text-slate-600">Sign in or create an account through the existing identity checks. Your interest reference does not grant membership or permission and is not linked to your provider identity automatically.</p></div>}</div>}<button disabled={pending} className="rounded bg-slate-950 px-4 py-3 font-semibold text-white disabled:opacity-50">{pending?'Submitting…':'Request Early Access'}</button></form>}</main>;
}
