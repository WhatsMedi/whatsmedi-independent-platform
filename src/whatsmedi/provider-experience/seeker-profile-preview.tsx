import { buildSeekerProfilePreview } from './seeker-profile-preview-model';

export function SeekerProfilePreview({ fields, details }: {fields:unknown;details:unknown}) {
  const view=buildSeekerProfilePreview(fields,details);
  if(!view)return null;
  return (
    <section className="overflow-hidden rounded-2xl border bg-white" aria-label="Private seeker-facing website preview">
      <header className="bg-blue-950 p-5 text-white sm:p-7">
        <p className="text-xs font-semibold uppercase tracking-wide text-blue-200">Private preview · not published</p>
        <p className="mt-3 text-sm text-blue-200">WhatsMedi Provider Connect · {view.category}</p>
        <h3 className="mt-2 break-words text-2xl font-semibold">{view.displayName}</h3>
        <p className="mt-3 text-sm text-blue-100">Proposed provider information. Credentials and services are not independently confirmed by this preview.</p>
      </header>
      <div className="space-y-5 p-5 sm:p-7">
        <h4 className="text-lg font-semibold text-slate-900">Plan your visit</h4>
        {view.sections.length ? <dl className="grid gap-3 sm:grid-cols-2">{view.sections.map(section=><div key={section.key} className="min-w-0 rounded-lg border p-3"><dt className="text-sm font-semibold text-slate-900">{section.label}</dt><dd className="mt-1 break-words text-sm text-slate-700">{section.value}</dd></div>)}</dl> : <p className="text-sm text-slate-600">No additional visit information has been saved.</p>}
        <div className="grid gap-2 sm:grid-cols-2">{view.actions.map(action=><div key={action.label} className="rounded-lg border bg-slate-50 p-3"><p className="text-sm font-medium text-slate-900">{action.label}</p><p className="mt-1 text-xs text-slate-600">Not available until release approval</p></div>)}</div>
        <p className="text-sm text-slate-600">Not an emergency service. No government KYD code, verified badge, booking link or public contact destination is issued here.</p>
      </div>
    </section>
  );
}
