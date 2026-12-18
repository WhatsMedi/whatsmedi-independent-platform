import { digitalPresenceReadiness } from './digital-presence-readiness';

const labels = {
  restricted: 'Provider restricted — contact support',
  verification_required: 'Independent credential verification required',
  publication_required: 'Separate public listing approval required',
  destination_required: 'Published destination validation required',
} as const;

export function DigitalPresencePreview({ organisationName, activation }: {
  organisationName: string;
  activation: Parameters<typeof digitalPresenceReadiness>[0];
}) {
  const readiness = digitalPresenceReadiness(activation);
  if (!readiness) return null;
  return (
    <section className="mt-6 space-y-4 rounded-2xl border border-blue-200 bg-blue-50 p-5" aria-label="Digital provider presence">
      <div>
        <h3 className="text-lg font-semibold">Digital presence and Patient Connect</h3>
        <p className="mt-1 text-sm text-slate-700">Your website, visiting card and patient-connect QR will share one approved public destination.</p>
      </div>
      <article className="rounded-xl border bg-white p-5" aria-label="Private profile preview">
        <p className="text-xs font-semibold uppercase tracking-wide text-blue-800">Private preview · not published</p>
        <h4 className="mt-2 text-xl font-semibold text-slate-900">{organisationName}</h4>
        <p className="mt-1 text-sm text-slate-600">{String(activation?.provider_type).toLowerCase()} · WhatsMedi Provider Connect</p>
        <p className="mt-4 text-sm font-medium text-slate-900">{labels[readiness]}</p>
      </article>
      <div className="grid gap-2 sm:grid-cols-3">
        {['Public website', 'Digital visiting card', 'Patient Connect QR'].map(label => (
          <div key={label} className="rounded-lg border bg-white p-3 text-sm"><strong>{label}</strong><p className="mt-1 text-slate-600">Publication unavailable</p></div>
        ))}
      </div>
      <p className="text-sm text-slate-700">No private credential documents, account identifiers or patient data are included. This preview is not a verification badge or an official KYD QR. Sharing remains disabled until the publication and destination checks are implemented.</p>
    </section>
  );
}
