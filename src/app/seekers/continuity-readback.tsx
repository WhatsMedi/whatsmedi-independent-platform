'use client';
import Link from 'next/link';
import { continuitySignInHref } from '@/lib/auth/login-destination';
import { useEffect, useRef, useState } from 'react';
type Item = { id: string; title: string; summary?: string };
type Snapshot = { now: Item[]; next: Item[] };
function validItems(value: unknown): value is Item[] {
  return Array.isArray(value) && value.every(item => item && typeof item.id === 'string' && typeof item.title === 'string' && (item.summary === undefined || typeof item.summary === 'string'));
}
export function ContinuityReadback({ filter }: { filter?: 'now' | 'next' }) {
  return <ContinuityReadbackBody key={filter ?? 'all'} filter={filter} />;
}
function ContinuityReadbackBody({ filter }: { filter?: 'now' | 'next' }) {
  const [state, setState] = useState<'LOADING' | 'UNAUTHORIZED' | 'SETUP_REQUIRED' | 'BACKEND_UNAVAILABLE' | 'READY' | 'NO_ACTIVE_ITEMS'>('LOADING');
  const [data, setData] = useState<Snapshot | null>(null);
  const [attempt, setAttempt] = useState(0);
  const retry = () => { setState('LOADING'); setData(null); setAttempt(value => value + 1); };
  useEffect(() => {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 15000);
    let current = true;
    fetch('/api/seeker/continuity', { cache: 'no-store', credentials: 'same-origin', signal: abort.signal }).then(async response => {
      if (!current) return;
      if (response.status === 401) { setState('UNAUTHORIZED'); return; }
      if (response.status === 403) { setState('SETUP_REQUIRED'); return; }
      if (!response.ok) { setState('BACKEND_UNAVAILABLE'); return; }
      const value: unknown = await response.json();
      if (!current) return;
      const snapshot = value as Snapshot | null;
      if (!snapshot || !validItems(snapshot.now) || !validItems(snapshot.next)) { setState('BACKEND_UNAVAILABLE'); return; }
      setData(snapshot);
      const count = filter ? snapshot[filter].length : snapshot.now.length + snapshot.next.length;
      setState(count ? 'READY' : 'NO_ACTIVE_ITEMS');
    }).catch(() => { if (current) setState('BACKEND_UNAVAILABLE'); }).finally(() => clearTimeout(timer));
    return () => { current = false; clearTimeout(timer); abort.abort(); };
  }, [attempt, filter]);
  if (state === 'LOADING') return <section role="status" aria-busy="true" className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500">Loading your authorised continuity…</section>;
  if (state === 'UNAUTHORIZED') return <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-6"><h2 className="font-semibold">Sign in to your personal account</h2><p className="mt-2 text-sm leading-6 text-slate-500">Your health information is private. A synthetic preview session does not provide access to personal records.</p><Link href={continuitySignInHref(filter)} className="mt-4 inline-flex rounded-xl bg-slate-950 px-4 py-2.5 text-sm text-white focus-visible:ring-2 focus-visible:ring-teal-700">Sign in</Link></section>;
  if (state === 'SETUP_REQUIRED') return <PersonalContinuitySetup onReady={retry} />;
  if (state === 'BACKEND_UNAVAILABLE') return <section role="alert" className="mt-8 rounded-2xl border border-amber-200 bg-amber-50 p-6"><h2 className="font-semibold">Continuity is temporarily unavailable</h2><p className="mt-2 text-sm leading-6 text-slate-600">We could not load your records. This does not mean there are no pending items.</p><button onClick={retry} className="mt-4 rounded-xl border border-amber-300 bg-white px-4 py-2.5 text-sm font-semibold focus-visible:ring-2 focus-visible:ring-teal-700">Retry</button></section>;
  if (state === 'NO_ACTIVE_ITEMS') return <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-6"><h2 className="font-semibold">No active items recorded</h2><p className="mt-2 text-sm leading-6 text-slate-500">No {filter === 'next' ? 'next-step' : filter === 'now' ? 'current-priority' : 'current or next-step'} items were returned by your authorised continuity records.</p></section>;
  const buckets: Array<'now' | 'next'> = filter ? [filter] : ['now', 'next'];
  return <section aria-label="Authorised care continuity" className={`mt-8 grid gap-5 ${filter ? '' : 'md:grid-cols-2'}`}>{buckets.map(bucket => <div key={bucket} className="rounded-2xl border border-slate-200 bg-white p-6"><h2 className="font-semibold">{bucket === 'now' ? 'Now' : 'Next'}</h2><ul className="mt-4 space-y-4 text-sm">{data?.[bucket].map(item => <li key={item.id} className="border-t border-slate-100 pt-3"><p className="font-medium">{item.title}</p>{item.summary && <p className="mt-1 leading-6 text-slate-500">{item.summary}</p>}</li>)}</ul></div>)}</section>;
}

export function PersonalContinuitySetup({ onReady }: { onReady: () => void }) {
  const [consent, setConsent] = useState(false);
  const [settingUp, setSettingUp] = useState(false);
  const [setupError, setSetupError] = useState('');
  const setupLock = useRef(false);
  async function setup() {
    if (!consent || setupLock.current) return;
    setupLock.current = true;
    setSettingUp(true); setSetupError('');
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 15000);
    try {
      const response = await fetch('/api/seeker/setup', {
        method: 'POST', credentials: 'same-origin', signal: abort.signal,
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': crypto.randomUUID() },
        body: JSON.stringify({ consent: true, consentVersion: 'whatsmedi-personal-continuity-v1' }),
      });
      if (!response.ok) { setSetupError('Setup could not complete. Retry or contact support; existing access restrictions remain in effect.'); return; }
      onReady();
    } catch { setSetupError('Connection failed. You can retry setup.'); }
    finally { clearTimeout(timer); setupLock.current = false; setSettingUp(false); }
  }
  return <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-6"><h2 className="font-semibold">Set up your personal continuity</h2><p className="mt-2 text-sm leading-6 text-slate-600">Use your signed-in account for your own care records, pending work and follow-ups. This does not enable live AI, share records with providers or grant access to another person.</p><label className="mt-4 flex min-h-11 items-start gap-3 text-sm leading-6"><input type="checkbox" checked={consent} onChange={event => setConsent(event.target.checked)} className="mt-1.5 h-4 w-4 accent-teal-700"/>I consent to WhatsMedi creating or linking my own personal profile and using my authorised records for care continuity in Today and Next.</label><button disabled={!consent || settingUp} onClick={setup} className="mt-4 min-h-11 rounded-xl bg-slate-950 px-4 py-2.5 text-sm text-white disabled:opacity-50 focus-visible:ring-2 focus-visible:ring-teal-700">{settingUp ? 'Setting up…' : 'Set up my continuity'}</button>{setupError && <p role="alert" className="mt-3 text-sm text-red-700">{setupError}</p>}<Link href="/help" className="ml-4 text-sm text-teal-800 underline">Get help</Link></section>;
}
