import type { ProviderType } from './provider-type-registry';
import { getMmcKydGuidance } from './mmc-kyd-guidance';

export function MmcKydGuidance({ providerType }: { providerType: ProviderType | null | undefined }) {
  const guidance = getMmcKydGuidance(providerType);
  if (!guidance) return null;
  return (
    <section className="space-y-3 rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-slate-900" aria-label="Maharashtra Know Your Doctor assistance">
      <h2 className="text-base font-semibold">Maharashtra · Know Your Doctor assistance</h2>
      <p>For practitioners registered with the Maharashtra Medical Council. Check the applicable council and current notices before taking action.</p>
      <ol className="list-decimal space-y-2 pl-5">
        <li>{guidance.audience === 'practitioner' ? 'Check your registration details' : 'Ask each relevant practitioner to check their own registration details'} using the <a className="font-medium text-blue-800 underline" href={guidance.councilSearch} target="_blank" rel="noopener noreferrer">MMC doctor search</a>.</li>
        <li>Use the <a className="font-medium text-blue-800 underline" href={guidance.kydPortal} target="_blank" rel="noopener noreferrer">official KYD service</a> or <a className="font-medium text-blue-800 underline" href={guidance.identityServices} target="_blank" rel="noopener noreferrer">MMC identity services</a> for QR nameplate requests.</li>
        <li>Check <a className="font-medium text-blue-800 underline" href={guidance.notices} target="_blank" rel="noopener noreferrer">current MMC notices</a> for applicable display requirements, deadlines and practice locations.</li>
      </ol>
      <p className="font-medium">WhatsMedi provides independent guidance only. We do not issue official KYD plates, assess statutory compliance, or replace the MMC QR with a WhatsMedi patient-connect QR.</p>
      <p>Do not share council passwords, OTPs or identity documents through this guide. Use the official portal. Guidance reviewed: {guidance.reviewedOn}.</p>
    </section>
  );
}
