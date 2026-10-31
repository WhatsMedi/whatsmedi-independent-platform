'use client';
import { useState } from 'react';
const scenarios = [['success', 'Successful coordination'], ['laboratory_decline', 'Laboratory decline'], ['consent_withdrawn', 'Consent withdrawal'], ['paused_provider', 'Paused provider'], ['unauthorised_actor', 'Unauthorised actor denial']] as const;
type DemoResult = { scenario: string; participants: { label: string; tenant: string }[]; episode: { id: string; status: string; version: number; requests: { id: string; state: string; version: number }[] }; consentBoundary: string; audit: { action: string; correlationId: string }[]; correlationId: string; followUp: { status: string; writeHealthOS: false }; message: string; denied: string | null; };
export function CareEpisodeDemo() {
  const [scenario, setScenario] = useState<(typeof scenarios)[number][0]>('success');
  const [result, setResult] = useState<DemoResult | null>(null);
  const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  async function run() {
    setBusy(true); setError(''); setResult(null);
    try {
      const response = await fetch('/api/provider/care-episode-demo', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ scenario }) });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(payload?.error?.message ?? 'Synthetic demonstration unavailable.');
      setResult(payload.data);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Synthetic demonstration unavailable.'); } finally { setBusy(false); }
  }
  return (
    <section className="space-y-5 rounded-2xl border border-teal-200 bg-white p-6 shadow-sm">
      <div className="space-y-2"><p className="text-sm font-bold tracking-wide text-teal-800">OFFLINE SYNTHETIC DEMO — NOT LIVE HEALTHCARE</p><h2 className="text-xl font-semibold text-slate-900">Multi-provider care episode</h2><p className="text-sm text-slate-600">This runs server-side J0–J3 domain contracts using disposable synthetic identities. It creates no patient, provider, clinical, commerce, messaging, or Health OS record.</p></div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end"><label className="grid gap-1 text-sm font-medium text-slate-700">Scenario
        <select className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900" value={scenario} disabled={busy} onChange={(event) => setScenario(event.target.value as (typeof scenarios)[number][0])}>{scenarios.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
      </label><button type="button" onClick={run} disabled={busy} className="rounded-lg bg-teal-700 px-4 py-2 font-semibold text-white transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-60">{busy ? 'Running synthetic demo…' : 'Run Care Episode Demo'}</button></div>
      {error ? <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</p> : null}
      {result ? <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-800">
        <p role="status" className="font-medium text-slate-900">{result.message}</p>
        <div className="grid gap-3 md:grid-cols-3">{result.participants.map((participant) => <div key={participant.label} className="rounded-lg bg-white p-3"><p className="font-semibold">{participant.label}</p><p className="text-slate-600">{participant.tenant}</p></div>)}</div>
        <dl className="grid gap-2 sm:grid-cols-2"><div><dt className="text-slate-600">Episode aggregate state</dt><dd className="font-semibold">{result.episode.status}</dd></div><div><dt className="text-slate-600">Consent boundary</dt><dd className="font-semibold">{result.consentBoundary}</dd></div><div><dt className="text-slate-600">Follow-up handoff</dt><dd className="font-semibold">{result.followUp.status}; writeHealthOS: {String(result.followUp.writeHealthOS)}</dd></div><div><dt className="text-slate-600">Audit correlation</dt><dd className="break-all font-mono text-xs">{result.correlationId}</dd></div></dl>
        <div><p className="mb-2 font-semibold">Request lifecycle</p><ul className="space-y-1">{result.episode.requests.map((request, index) => <li key={request.id} className="rounded bg-white p-2">{index === 0 ? 'Seeker → doctor' : 'Doctor → laboratory'}: {request.state} (version {request.version}) — {request.id}</li>)}</ul></div>
        <div><p className="mb-2 font-semibold">Minimum-necessary audit events</p><ul className="space-y-1">{result.audit.map((event, index) => <li key={event.action + '-' + index} className="rounded bg-white p-2">{event.action}: {event.correlationId}</li>)}</ul></div>
        {result.denied ? <p className="rounded bg-amber-50 p-3 font-medium text-amber-900">Safe denial: {result.denied}</p> : null}
      </div> : null}
    </section>
  );
}
