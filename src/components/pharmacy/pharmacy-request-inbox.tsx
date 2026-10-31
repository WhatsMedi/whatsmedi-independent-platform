'use client';

import { useEffect, useState } from 'react';

type Request = {
  bindingId: string;
  requestId: string;
  state: 'REQUESTED' | 'QUOTED' | 'ORDERED' | 'FULFILMENT' | 'COMPLETED' | 'EXCEPTION';
  sequence: number;
  quote?: { reference: string; version: number; currency: 'INR'; totalMinor: number; expiresAt: string; status: string } | null;
};

export function PharmacyRequestInbox() {
  const [requests, setRequests] = useState<Request[]>([]);
  const [status, setStatus] = useState('Loading only requests assigned to your qualified pharmacist identity…');
  const [busy, setBusy] = useState<string | null>(null);

  const load = async () => {
    const response = await fetch('/api/v1/whatsmedi/pharmacy/provider-actions', { cache: 'no-store' });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error?.message ?? 'Assigned request inbox unavailable');
    setRequests(Array.isArray(data.requests) ? data.requests : []);
  };

  useEffect(() => { void load().then(() => setStatus('No payment is collected or marked successful here.')).catch((error) => setStatus(error instanceof Error ? error.message : 'Assigned request inbox unavailable')); }, []);

  const action = async (request: Request, kind: 'quote' | 'fulfilment' | 'exception') => {
    const key = crypto.randomUUID();
    setBusy(request.requestId + kind);
    try {
      const body = kind === 'quote'
        ? { action: 'quote', requestId: request.requestId, quote: { reference: `QUOTE-${request.requestId.slice(0, 8).toUpperCase()}`, version: (request.quote?.version ?? 0) + 1, currency: 'INR', totalMinor: 0, expiresAt: new Date(Date.now() + 30 * 60_000).toISOString() } }
        : { action: kind, requestId: request.requestId };
      const response = await fetch('/api/v1/whatsmedi/pharmacy/provider-actions', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'idempotency-key': key },
        body: JSON.stringify(body),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error?.message ?? 'Action was not recorded');
      setStatus(kind === 'quote' ? 'Quote intent recorded. Set an authoritative price only through the approved inventory/pricing integration.' : 'Action recorded; external payment confirmation remains required.');
      await load();
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Action was not recorded');
    } finally {
      setBusy(null);
    }
  };

  return <main className="min-h-screen bg-slate-50 px-5 py-8 text-slate-900"><section className="mx-auto max-w-4xl space-y-5 rounded-3xl border bg-white p-7 shadow-sm"><header><p className="text-sm font-medium text-teal-700">WhatsMedi Pharmacy™ · Controlled Request Inbox</p><h1 className="mt-2 text-3xl font-semibold">Pharmacist-controlled request flow</h1><p className="mt-3 text-slate-600">Only a qualified, independently reviewed pharmacy identity can see this minimal request state. Prescription bytes and patient detail remain outside this inbox.</p></header><p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">OFFLINE / INTEGRATION-DEPENDENT: quotes require an approved pricing source; payment and completion require an external authoritative confirmation.</p>{requests.length === 0 ? <p className="rounded-xl bg-slate-50 p-5 text-sm text-slate-600">No assigned requests are available.</p> : <div className="space-y-3">{requests.map((request) => <article className="rounded-2xl border p-5" key={request.requestId}><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="font-semibold">Request {request.requestId}</h2><p className="mt-1 text-sm text-slate-600">State: {request.state} · sequence {request.sequence}</p>{request.quote && <p className="mt-1 text-sm text-slate-600">Current quote {request.quote.reference} v{request.quote.version}: {request.quote.status}</p>}</div><div className="flex flex-wrap gap-2">{request.state === 'REQUESTED' && <button className="rounded bg-teal-700 px-3 py-2 text-sm text-white disabled:opacity-50" disabled={busy !== null} onClick={() => void action(request, 'quote')}>Prepare controlled quote</button>}{request.state === 'ORDERED' && <button className="rounded bg-teal-700 px-3 py-2 text-sm text-white disabled:opacity-50" disabled={busy !== null} onClick={() => void action(request, 'fulfilment')}>Record fulfilment handoff</button>}{!['COMPLETED', 'EXCEPTION'].includes(request.state) && <button className="rounded border px-3 py-2 text-sm disabled:opacity-50" disabled={busy !== null} onClick={() => void action(request, 'exception')}>Record exception</button>}</div></div></article>)}</div>}<p role="status" className="text-sm text-slate-600">{status}</p></section></main>;
}
