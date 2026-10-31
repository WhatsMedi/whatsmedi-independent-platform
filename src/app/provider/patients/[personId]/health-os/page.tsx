import Link from 'next/link';
import { requireAuthorizedProvider } from '@/whatsmedi/provider-experience/page-auth';
import { HealthOSError, HealthOSService } from '@/whatsmedi/health-os/service';
import { SupabaseHealthOSRepository } from '@/whatsmedi/health-os/supabase-repository';
import type { PersonId } from '@/whatsmedi/identity/types';

export default async function HealthOSPage({
  params,
}: {
  params: Promise<{ personId: string }>;
}) {
  const { db, authorization } = await requireAuthorizedProvider();
  const { personId } = await params;
  let state;
  try {
    state = await new HealthOSService(
      new SupabaseHealthOSRepository(db)
    ).reconstruct(authorization, personId as PersonId, 'care_coordination');
  } catch (error) {
    if (!(error instanceof HealthOSError)) throw error;
  }
  if (!state)
    return (
      <main className="p-6">
        <h1>Health OS unavailable</h1>
        <p>
          Authorized longitudinal context could not be loaded. No patient data
          is displayed.
        </p>
      </main>
    );
  const facts = [
    ...state.conditions,
    ...state.medications,
    ...state.allergies,
    ...state.observations,
    ...state.reports,
    ...state.encounters,
  ];
  return (
    <main className="mx-auto max-w-5xl space-y-6 p-6">
      <Link href={`/provider/patients/${personId}`}>Back to patient</Link>
      <h1 className="text-2xl font-semibold">
        Longitudinal Health OS — {state.person.displayName ?? 'Patient'}
      </h1>
      <p>
        Authorized care-coordination context. Reported facts retain their source
        and verification status. Operational next steps are not diagnoses or
        clinical advice.
      </p>
      <section>
        <h2 className="text-xl font-semibold">Next operational actions</h2>
        <ul>
          {state.nextActions.map((a) => (
            <li key={`${a.kind}:${a.entityId}`}>
              {a.reason} — {a.entityId}
            </li>
          ))}
        </ul>
        {!state.nextActions.length && (
          <p>No next action is supported by the available data.</p>
        )}
      </section>
      <section>
        <h2 className="text-xl font-semibold">Health context</h2>
        <ul>
          {facts.map((f) => (
            <li key={`${f.domain}:${f.id}`}>
              {f.domain}: {f.displayText} — {f.status}; source: {f.source};
              verification: {f.verificationStatus}
              {f.domain === 'observation' && (
                <span>
                  {' '}
                  · value:{' '}
                  {f.valueNumeric ?? f.valueText ?? 'Value unavailable'}{' '}
                  {f.unit ?? ''} · {f.code ?? ''} · {f.effectiveAt}
                </span>
              )}
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h2 className="text-xl font-semibold">Care journey links</h2>
        <p>
          {state.journeys.length} journeys · {state.appointments.length}{' '}
          appointments · {state.tasks.length} actions · {state.followUps.length}{' '}
          follow-ups · {state.outcomes.length} outcomes
        </p>
        <ul>
          {state.journeys.map((j) => (
            <li key={j.id}>
              {j.id}: {j.state}
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h2 className="text-xl font-semibold">Patient timeline</h2>
        <ol>
          {state.timeline.map((e) => (
            <li key={e.eventId}>
              <time>{e.timestamp}</time> — {e.eventType}:{' '}
              {e.metadata.displayText ?? ''} ({e.source})
            </li>
          ))}
        </ol>
      </section>
      <section>
        <h2 className="text-xl font-semibold">Audit</h2>
        <ul>
          {state.audit.map((a) => (
            <li key={a.id}>
              {a.createdAt} — {a.action} — {a.correlationId}
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
