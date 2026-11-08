import Link from 'next/link';
import type { Metadata } from 'next';
import { requireAuthorizedProvider } from '@/whatsmedi/provider-experience/page-auth';
import { readOperationalHealthMap } from '@/whatsmedi/health-os/operational-health-map';
import { HealthMapRefresh } from './refresh';
import { HEALTHMAP_CAPABILITIES } from '@/whatsmedi/health-os/health-map-capabilities';

export const metadata: Metadata = { title: 'HealthMap | WhatsMedi One', robots: { index: false, follow: false } };
const date = (value: string | null) => value ? new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' }).format(new Date(value)) + ' IST' : 'No recorded update';

export default async function HealthMapPage() {
  const { db, authorization } = await requireAuthorizedProvider();
  const view = await readOperationalHealthMap(db, authorization);
  const maxServices = Math.max(1, ...view.supply.map(row => row.activeServiceCount));
  return <main className="mx-auto max-w-6xl space-y-7 p-6 text-slate-950">
    <Link href="/provider" className="text-teal-800 underline">← WhatsMedi One</Link>
    <header><p className="text-sm font-medium text-teal-800">WhatsMedi HealthMap</p><h1 className="mt-2 text-3xl font-semibold">Your service coverage & activity</h1><p className="mt-3 max-w-3xl text-slate-600">Derived automatically from your account’s recorded services, requests and Health OS events. No separate HealthMap form is needed.</p></header>
    <div className="flex flex-wrap items-center gap-4"><HealthMapRefresh /><p className="text-sm text-slate-600">Snapshot: {date(view.generatedAt)} · Refreshes every minute while this page is visible.</p></div>
    <aside className="rounded-xl border border-teal-200 bg-teal-50 p-5 text-sm">Private account aggregates only. Listed providers and active service records do not establish verification, availability or eligibility to fulfil a request. This is an operational coverage view, not disease prevalence or a public population heatmap.</aside>
    <section aria-labelledby="coverage-heading"><h2 id="coverage-heading" className="text-xl font-semibold">Coverage by location & capability</h2>
      {view.supply.length ? <div className="mt-4 overflow-x-auto rounded-xl border"><table className="w-full text-left text-sm"><caption className="sr-only">Service records grouped by location, capability and delivery mode</caption><thead className="bg-slate-100"><tr>{['Location', 'Capability', 'Delivery', 'Listed providers', 'Active services'].map(label => <th scope="col" key={label} className="p-4">{label}</th>)}</tr></thead><tbody>{view.supply.map((row, i) => <tr key={`${row.location}:${row.capability}:${row.deliveryMode}:${i}`} className="border-t"><th scope="row" className="p-4">{row.location}</th><td className="p-4">{row.capability}</td><td className="p-4">{row.deliveryMode}</td><td className="p-4">{row.providerCount}</td><td className="p-4"><span className="font-semibold">{row.activeServiceCount}</span><div aria-hidden="true" className="mt-2 h-2 rounded bg-slate-100"><div className="h-2 rounded bg-teal-700" style={{ width: `${row.activeServiceCount / maxServices * 100}%` }} /></div></td></tr>)}</tbody></table></div> : <p className="mt-4 rounded-xl border p-5">No service coverage is recorded for your account. <Link className="text-teal-800 underline" href="/provider/services">Review services</Link>. Verification and activation requirements still apply.</p>}
    </section>
    <section aria-labelledby="requests-heading"><h2 id="requests-heading" className="text-xl font-semibold">Recorded provider requests</h2>{view.requestStates.length ? <ul className="mt-4 grid gap-3 sm:grid-cols-3">{view.requestStates.map(row => <li key={row.state} className="rounded-xl border p-5"><p>{row.state}</p><p className="mt-2 text-2xl font-semibold">{row.count}</p></li>)}</ul> : <p className="mt-4">No provider requests are recorded for this account.</p>}<Link href="/provider/appointments" className="mt-4 inline-block py-3 text-teal-800 underline">Review assigned work</Link></section>
    <section className="rounded-xl border bg-slate-50 p-5"><h2 className="text-xl font-semibold">Source activity & freshness</h2><dl className="mt-4 space-y-3 text-sm"><div><dt>Recorded Health OS events</dt><dd>{view.eventCount}</dd></div><div><dt>Latest health event</dt><dd>{date(view.latestHealthEventAt)}</dd></div><div><dt>Latest provider request update</dt><dd>{date(view.latestProviderRequestAt)}</dd></div></dl><p className="mt-4 text-sm text-slate-600">Source: canonical Health OS, provider requests and service records. Refreshing does not create new source events or certify that supply is current.</p></section>
    <details className="rounded-xl border p-5"><summary className="cursor-pointer font-semibold">HealthMap capability roadmap</summary><p className="mt-3 text-sm text-slate-600">Recovered from the existing HealthMap programme. These scope entries are disabled by default; they do not claim live clinical, forecasting or public-health services.</p><ul className="mt-4 grid gap-2 text-sm sm:grid-cols-2">{HEALTHMAP_CAPABILITIES.map(capability => <li key={capability} className="rounded bg-slate-50 p-3">{capability.replaceAll('_', ' ')} · Not released</li>)}</ul></details>
  </main>;
}
