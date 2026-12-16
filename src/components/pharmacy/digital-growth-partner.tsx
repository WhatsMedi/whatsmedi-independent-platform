'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { PrivateStorefrontPreview } from '@/whatsmedi/pharmacy/digital-growth-service';

export const DIGITAL_GROWTH_VISIBLE_ACTIONS = ['Private profile', 'Secure QR/profile link', 'Permitted local-presence settings', 'Pause digital growth', 'Non-destructive exit'] as const;
type View = { providerId: string; privatePresencePath: string; privateProfileUrl: string; requiresAuthentication: true; publicListingEnabled: false; regulatedServicesEnabled: false; settings: { enabledServices: string[]; businessHours: string | null; profileSummary: string | null }; storefrontPreview: PrivateStorefrontPreview; metrics: { status: string } };

export function DigitalGrowthPartner() {
  const [view, setView] = useState<View | null>(null);
  const [status, setStatus] = useState('Loading your private Pharmacy Digital Growth workspace…');
  const [busy, setBusy] = useState(false);
  const reload = async () => {
    const response = await fetch('/api/pharmacy/digital-growth', { cache: 'no-store' });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error?.message ?? 'Private workspace unavailable');
    setView(data.data);
  };
  useEffect(() => { void reload().then(() => setStatus('Private workspace loaded. Public listing and regulated services remain disabled.')).catch((error) => setStatus(error instanceof Error ? error.message : 'Private workspace unavailable')); }, []);
  const pause = async (action: 'pause' | 'offboard') => {
    setBusy(true);
    try {
      const response = await fetch('/api/pharmacy/digital-growth', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Idempotency-Key': crypto.randomUUID() }, body: JSON.stringify({ action, reason: action === 'pause' ? 'Owner requested digital-growth pause' : 'Owner requested non-destructive digital-growth exit' }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error?.message ?? 'Operation unavailable');
      setView(null);
      setStatus(action === 'pause' ? 'Digital-growth access paused. No public or regulated service was activated.' : 'Digital-growth exit recorded as a non-destructive pause.');
    } catch (error) { setStatus(error instanceof Error ? error.message : 'Operation unavailable'); }
    finally { setBusy(false); }
  };
  return <main className="min-h-screen bg-slate-50 px-5 py-8 text-slate-900"><section className="mx-auto max-w-3xl space-y-5 rounded-3xl border bg-white p-7 shadow-sm"><header><p className="text-sm font-medium text-teal-700">WhatsMedi Pharmacy™ · Private Digital Growth</p><h1 className="mt-2 text-3xl font-semibold">Your Pharmacy Digital Space</h1><p className="mt-3 text-slate-600">A private operational workspace. It is not a public verification badge, medicine catalogue, checkout, payment service, or messaging channel.</p></header><section className="rounded-2xl bg-slate-50 p-5"><h2 className="font-semibold">Available in this controlled release</h2><ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-slate-700">{DIGITAL_GROWTH_VISIBLE_ACTIONS.map((item) => <li key={item}>{item}</li>)}</ul></section>{view && <section className="space-y-3 rounded-2xl border p-5"><h2 className="font-semibold">Private profile</h2><p className="text-sm">Provider space: {view.privatePresencePath}</p><a className="inline-block rounded bg-teal-700 px-4 py-2 text-white" href={view.privateProfileUrl}>Open secure profile link</a><Link className="inline-block rounded border border-teal-700 px-4 py-2 text-teal-800" href="/pharmacy/partner/requests">Open controlled request inbox</Link><p className="text-sm text-slate-600">QR/profile entry requires authentication. Public listing: disabled. Regulated services: disabled.</p><p className="text-sm text-slate-600">Metrics: {view.metrics.status.replaceAll('_', ' ')}.</p><section aria-label="Private pharmacy website preview" className="space-y-3 rounded-xl border bg-slate-50 p-4"><h3 className="font-semibold">Website preview</h3><p className="text-sm text-slate-600">Private preview only — not published or accessible to customers.</p>{view.storefrontPreview?.state === 'private_preview' ? <><p className="whitespace-pre-wrap text-sm">{view.storefrontPreview.profileSummary ?? 'No pharmacy description saved.'}</p><p className="text-sm">Business hours: {view.storefrontPreview.businessHours ?? 'Not provided'}</p></> : <p className="text-sm" role="status">Preview unavailable: {view.storefrontPreview?.state === 'unavailable' ? view.storefrontPreview.reason.replaceAll('_', ' ') : 'server preview not available'}.</p>}</section></section>}<div className="flex flex-wrap gap-3"><button disabled={busy || !view} className="rounded border border-teal-700 px-4 py-2 text-teal-800 disabled:opacity-50" onClick={() => void pause('pause')}>Pause Digital Growth</button><button disabled={busy || !view} className="rounded border px-4 py-2 text-slate-700 disabled:opacity-50" onClick={() => void pause('offboard')}>Exit Digital Growth Safely</button></div><p role="status" className="text-sm text-slate-600">{status}</p></section></main>;
}
