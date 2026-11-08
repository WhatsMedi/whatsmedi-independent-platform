import type { Metadata } from 'next';
import Link from 'next/link';
import { PublicPage } from '@/whatsmedi/website/public-site';
import { publicSiteMap, WORKSPACE_ENTRIES } from '@/whatsmedi/website/site-map';

export const metadata: Metadata = { title: 'Site map | WhatsMedi', robots: { index: false, follow: false } };

export default function SiteMapPage() {
  const groups = publicSiteMap();
  return <PublicPage eyebrow="Site map" title="Explore WhatsMedi" summary="One platform. Four products. Find healthcare journeys, provider information, developer resources and your workspace.">
    <nav aria-label="Site map sections" className="mb-10 flex flex-wrap gap-3">
      {groups.map(group => <a key={group.id} href={`#${group.id}`} className="rounded-full border px-4 py-3 text-sm text-teal-800">{group.title}</a>)}
      <a href="#workspaces" className="rounded-full border px-4 py-3 text-sm text-teal-800">Workspaces & sign-in</a>
    </nav>
    <p className="mb-8 text-sm text-slate-600">These links describe WhatsMedi and its current direction. A page being listed does not mean its service is live. Check <Link href="/status" className="underline">service availability</Link> before relying on a capability.</p>
    <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
      {groups.map(group => <section key={group.id} id={group.id} aria-labelledby={`${group.id}-title`} className="scroll-mt-24 rounded-2xl border p-6">
        <h2 id={`${group.id}-title`} className="text-xl font-semibold">{group.title}</h2>
        <ul className="mt-4 space-y-1">{group.links.map(link => <li key={link.href}><Link href={link.href} className="block rounded-lg px-2 py-3 text-sm text-teal-800 hover:bg-teal-50 focus-visible:outline-2">{link.label}</Link></li>)}</ul>
      </section>)}
    </div>
    <section id="workspaces" aria-labelledby="workspaces-title" className="mt-10 scroll-mt-24 rounded-2xl border bg-slate-50 p-6">
      <h2 id="workspaces-title" className="text-xl font-semibold">Workspaces & sign-in</h2>
      <ul className="mt-5 grid gap-5 sm:grid-cols-2">{WORKSPACE_ENTRIES.map(item => <li key={item.href}><Link className="inline-block py-3 font-medium text-teal-800 underline" href={item.href}>{item.label}</Link><p className="text-sm text-slate-600">{item.note}</p></li>)}</ul>
    </section>
  </PublicPage>;
}
