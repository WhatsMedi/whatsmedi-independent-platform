import Link from 'next/link';
import { requireAuthorizedProvider } from '@/whatsmedi/provider-experience/page-auth';
import { patient360, OperationalError } from '@/whatsmedi/operations/service';
import { patient360WithHealthOS } from '@/whatsmedi/health-os/patient360';
import { HealthOSError } from '@/whatsmedi/health-os/service';
import {
  ConsentControls,
  JourneyControls,
  SendCommunication,
} from '../journey-controls';
export default async function PatientPage({
  params,
}: {
  params: Promise<{ personId: string }>;
}) {
  const { db, authorization } = await requireAuthorizedProvider(),
    { personId } = await params;
  let view;
  try {
    view = await patient360WithHealthOS(db, authorization, personId);
  } catch (error) {
    if (
      (error instanceof OperationalError || error instanceof HealthOSError) &&
      error.code === '42501'
    )
      return (
        <main className="mx-auto max-w-xl space-y-4 p-8">
          <Link href="/provider/patients">← Patients</Link>
          <p role="alert">
            Patient access requires the appropriate role and active
            care-coordination consent.
          </p>
          <ConsentControls personId={personId} />
        </main>
      );
    if (error instanceof HealthOSError && ['PGRST202', '42883'].includes(error.code)) {
      // Gate 3 is additive and not deployed yet. Keep authorized Gate 2 activity usable.
      view = { ...await patient360(db, authorization, personId), healthOS: null };
    } else throw error;
  }
  const { data: services, error } = await db
    .from('whatsmedi_services')
    .select('id,name')
    .eq('account_id', authorization.accountId)
    .eq('active', true);
  if (error) throw new Error('Service directory unavailable');
  return (
    <main className="mx-auto max-w-6xl space-y-6 p-6 text-slate-900">
      <Link href="/provider/patients">← Patient journeys</Link>
      <header className="rounded-2xl bg-slate-900 p-6 text-white">
        <p>WhatsMedi One · Patient 360</p>
        <h1 className="mt-2 text-3xl font-semibold">
          {view.person.display_name ?? 'Patient'}
        </h1>
        <p className="mt-2">Operational care history</p>
      </header>
      <section className="space-y-3 rounded-xl border p-5">
        <h2 className="text-xl font-semibold">Longitudinal health context</h2>
        <Link href={`/provider/patients/${personId}/health-os`}>
          Health history and next operational actions
        </Link>
        <p>
          Reported context retains its verification status; operational actions
          are not diagnoses.
        </p>
        {!view.healthOS && <p role="status">Longitudinal health context is not available in this deployment.</p>}
        {view.healthOS?.observations.map((o) => (
          <p key={o.id}>
            {o.displayText}:{' '}
            {o.valueNumeric ?? o.valueText ?? 'Value unavailable'}{' '}
            {o.unit ?? ''}
            {' · '}
            {o.code ?? ''}
            {' · '}
            {o.effectiveAt}
            {' · '}
            {o.source}
            {' · '}
            {o.verificationStatus}
          </p>
        ))}
      </section>
      {view.journeys.map((j) => (
        <JourneyControls
          key={j.id}
          journeyId={j.id}
          state={j.state}
          services={services ?? []}
        />
      ))}
      <section className="grid gap-5 md:grid-cols-2">
        <div className="space-y-3 rounded-xl border p-5">
          <h2 className="text-xl font-semibold">Care activity</h2>
          {view.needs.map((n) => (
            <p key={n.id}>{n.description}</p>
          ))}
          {view.tasks.map((t) => (
            <p key={t.id}>
              {t.title}: {t.status}
            </p>
          ))}
          {view.appointments.map((a) => (
            <p key={a.id}>
              Appointment: {a.status} · {a.scheduled_at}
            </p>
          ))}
          {view.followUps.map((f) => (
            <p key={f.id}>Follow-up: {f.status}</p>
          ))}
          {view.outcomes.map((o) => (
            <p key={o.id}>Outcome: {o.result}</p>
          ))}
        </div>
        <ConsentControls personId={personId} />
      </section>
      <section className="space-y-3 rounded-xl border p-5">
        <h2 className="text-xl font-semibold">Communications</h2>
        {view.communications.map((c) => (
          <div key={c.id}>
            {c.status}
            {c.status === 'queued' && view.journeys.length === 1 && (
              <SendCommunication
                journeyId={view.journeys[0].id}
                communicationId={c.id}
              />
            )}
          </div>
        ))}
      </section>
      <section className="rounded-xl border p-5">
        <h2 className="text-xl font-semibold">Patient timeline</h2>
        <ol className="mt-4 space-y-3">
          {view.timeline.map((e) => (
            <li key={e.id}>
              <time className="text-sm text-slate-500">{e.occurred_at}</time>
              <p>{e.title.replaceAll('_', ' ')}</p>
            </li>
          ))}
        </ol>
      </section>
      <details className="rounded-xl border p-5">
        <summary>Audit evidence · {view.audit.length} events</summary>
        {view.audit.map((a) => (
          <p className="mt-2 text-sm" key={a.id}>
            {a.action} · {a.correlation_id}
          </p>
        ))}
      </details>
    </main>
  );
}
