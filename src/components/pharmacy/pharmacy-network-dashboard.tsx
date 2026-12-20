'use client';
import { useState } from 'react';
import { PrivateWorkspaceStatus } from './private-workspace-status';
import { PrivateCredentialWorkspace } from './private-credential-workspace';
import { PrivateStockWorkspace } from './private-stock-workspace';
import { assessReadiness } from '@/whatsmedi/pharmacy-network/regulatory-readiness';
import { createWebsitePreview } from '@/whatsmedi/pharmacy-network/website-preview';
import { prepareSyntheticCounterPoster } from '@/whatsmedi/pharmacy-network/counter-poster';

export const WPN_DASHBOARD_MODULES = [
  ['Digital identity', 'Existing private provider profile'],
  ['Regulatory readiness', 'Private checklist prototype; regulatory review pending'],
  ['Website & disclosures', 'Draft template only; public hosting pending'],
  ['Stock integration', 'Private CSV workspace; hosted activation and browser acceptance pending'],
  ['QR & Health Point', 'Synthetic destinations only; QR issuance pending'],
  ['Partner & distribution', 'Attribution policy prototype; partner registry pending'],
  ['Subscriptions & revenue', 'Illustrative model; billing disabled'],
  ['Analytics & Value Ledger', 'Authoritative events not connected'],
] as const;

function demo() {
  const identity = { accountId: 'synthetic-account', providerId: 'synthetic-provider', slug: 'demo-pharmacy', partnerId: 'WM-PH-GNB-000001', qrId: '12345678-1234-4abc-8abc-123456789abc' };
  const context = { accountId: identity.accountId, providerId: identity.providerId, now: '2026-12-13T00:00:00Z' };
  const readiness = assessReadiness({
    ...context, jurisdiction: 'IN-UP', category: 'retail', identity: 'approved', licence: 'approved',
    premises: 'approved', pharmacist: 'pending', pharmacistPhoto: 'pending', photoPublicationAuthority: 'pending',
    stockReview: 'pending', stockAsOf: null, hospitalPriceReview: 'pending', websiteReview: 'pending', counterQrReview: 'pending',
  }, context);
  const website = createWebsitePreview(identity, {
    accountId: identity.accountId, providerId: identity.providerId,
    profile: { legalName: 'Fictional Pharmacy', category: 'retail', premisesAddress: 'Synthetic address', district: 'Gautam Buddha Nagar', pinCode: '201301', jurisdiction: 'IN-UP' },
    licences: [], pharmacist: null, stock: [], stockAsOf: null,
  });
  const poster = prepareSyntheticCounterPoster(identity, { accountId: identity.accountId, providerId: identity.providerId, synthetic: true });
  // No real record, raw HTML, clickable URL or QR code is returned to the panel.
  return { readiness, websiteDraft: website.proposedPath, posterStatus: poster.displayStatus };
}

export function PharmacyNetworkDashboard() {
  const [showDemo, setShowDemo] = useState(false);
  const [statusRevision, setStatusRevision] = useState(0);
  const invalidateStatus = () => setStatusRevision(value => value + 1);
  const example = showDemo ? demo() : null;
  return <section className="space-y-5 rounded-2xl border p-5" aria-labelledby="wpn-dashboard-title">
    <header>
      <p className="text-xs font-semibold uppercase tracking-wide text-teal-700">WhatsMedi Pharmacy One™</p>
      <h2 id="wpn-dashboard-title" className="mt-2 text-xl font-semibold">Your pharmacy digital readiness workspace</h2>
      <p className="mt-2 text-sm text-slate-600">Module status, not actual pharmacy readiness. Credential records are displayed by the existing private workspace. Stock drafts use a restricted synthetic preview API when enabled. Public publishing and billing are unavailable.</p>
    </header>
    <div className="grid gap-3 sm:grid-cols-2">
      {WPN_DASHBOARD_MODULES.map(([title, status]) => <article key={title} className="rounded-xl border border-slate-200 bg-slate-50 p-3"><h3 className="font-semibold">{title}</h3><p className="mt-1 text-xs leading-5 text-slate-600">{status}</p></article>)}
    </div>
    <nav aria-label="Pharmacy workspace sections" className="flex flex-wrap gap-2">
      <a href="#wpn-status" className="rounded-lg border px-3 py-2 text-sm font-semibold">Backend status</a>
      <a href="#wpn-credentials" className="rounded-lg border px-3 py-2 text-sm font-semibold">Licence &amp; pharmacist</a>
      <a href="#wpn-stock" className="rounded-lg border px-3 py-2 text-sm font-semibold">Stock &amp; website draft</a>
    </nav>
    <div id="wpn-status" className="scroll-mt-4"><PrivateWorkspaceStatus key={statusRevision} invalidated={statusRevision > 0} /></div>
    <div id="wpn-credentials" className="scroll-mt-4"><PrivateCredentialWorkspace onStatusInvalidated={invalidateStatus} /></div>
    <div id="wpn-stock" className="scroll-mt-4"><PrivateStockWorkspace onStatusInvalidated={invalidateStatus} /></div>
    <button type="button" aria-expanded={showDemo} onClick={() => setShowDemo(v => !v)} className="rounded-lg border border-teal-700 px-4 py-2 text-sm font-semibold text-teal-800">{showDemo ? 'Hide fictional example' : 'View fictional readiness example'}</button>
    {example && <div className="space-y-3 rounded-xl border border-amber-300 bg-amber-50 p-4">
      <p className="text-xs font-semibold text-amber-900">FICTIONAL DATA ONLY — NOT YOUR PHARMACY</p>
      <h3 className="text-lg font-semibold">Example checklist: {example.readiness.reviewed}/{example.readiness.total} reviewed</h3>
      <p className="text-sm">Checklist progress: {example.readiness.checklistProgressPercent}%. Not a legal compliance score.</p>
      <ul className="space-y-2 text-sm">{example.readiness.items.map(item => <li key={item.id}><b>{item.id.replaceAll('_',' ')}</b> · {item.status.replaceAll('_',' ')}<p className="text-xs text-slate-600">{item.nextAction}</p></li>)}</ul>
      <p className="text-sm">Reserved example website path: <code>{example.websiteDraft}</code> (not a link)</p>
      <p className="text-sm">Poster: {example.posterStatus.replaceAll('_',' ')}</p>
      <p className="font-semibold text-sm">Publication not authorized.</p>
    </div>}
  </section>;
}
