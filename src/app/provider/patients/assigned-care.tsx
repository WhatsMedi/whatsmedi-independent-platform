import Link from 'next/link';
import { requireAuthorizedProvider } from '@/whatsmedi/provider-experience/page-auth';
import { resolveProviderExperience } from '@/whatsmedi/provider-experience/service';
import { OperationalError, patient360 } from '@/whatsmedi/operations/service';
import { PatientEntry } from './journey-controls';

type Props = { page?: string; followUps?: boolean };
const link =
  'inline-flex min-h-11 items-center rounded-xl border bg-white px-4 text-sm font-medium text-teal-800';
const limit = 10;

export async function AssignedCare({ page, followUps = false }: Props) {
  const { db, authorization } = await requireAuthorizedProvider();
  const context = await resolveProviderExperience(db, authorization);
  const root = followUps ? '/provider/follow-ups' : '/provider/patients';
  const current = page && /^[1-9][0-9]{0,4}$/.test(page) ? Number(page) : 1;
  const offset = (current - 1) * limit;
  if (
    !context.entitlements.digitalClinic ||
    !context.activatedCapabilities.caredesk ||
    !context.permissions.includes('clinical:read')
  ) {
    return (
      <main className="mx-auto max-w-xl space-y-5 p-8">
        <Link href="/provider" className={link}>
          Provider portal
        </Link>
        <p>This area requires an active care desk and patient record access.</p>
      </main>
    );
  }

  let query = db
    .from('whatsmedi_journeys')
    .select('id,person_id,state,updated_at')
    .eq('account_id', authorization.accountId)
    .eq('owner_user_id', authorization.userId);
  if (followUps) query = query.eq('state', 'FOLLOW_UP_DUE');
  const result = await query
    .order('updated_at', { ascending: !followUps })
    .order('id')
    .range(offset, offset + limit);
  const rows = result.data ?? [];
  // Only return minimal details from the consent-checked view for the assigned journey.
  const views = new Map<string, ReturnType<typeof patient360>>();
  const cards = await Promise.all(
    rows.slice(0, limit).map(async (row) => {
      try {
        const read = views.get(row.person_id) ?? patient360(db, authorization, row.person_id);
        views.set(row.person_id, read);
        const snapshot = await read;
        const journey = snapshot.journeys.find(
          (item) => item.id === row.id && item.owner_user_id === authorization.userId
        );
        if (
          snapshot.person.id !== row.person_id ||
          !journey ||
          (followUps && journey.state !== 'FOLLOW_UP_DUE')
        )
          return null;
        return {
          id: row.id,
          person: row.person_id,
          label: snapshot.person.display_name || 'Patient',
          state: journey.state,
          changed: row.updated_at,
        };
      } catch (error) {
        if (error instanceof OperationalError && error.code === '42501') return null;
        return 'unavailable' as const;
      }
    })
  );
  const partial = result.error || cards.includes('unavailable');
  return (
    <main className="mx-auto max-w-5xl space-y-6 px-5 py-8 text-slate-900">
      <nav className="flex flex-wrap gap-2" aria-label="Provider navigation">
        <Link href="/provider" className={link}>
          Provider portal
        </Link>
        <Link href="/provider/appointments" className={link}>
          Appointments
        </Link>
        <Link href={followUps ? '/provider/patients' : '/provider/follow-ups'} className={link}>
          {followUps ? 'All assigned requests' : 'Follow-ups due'}
        </Link>
        {context.activatedCapabilities.crm && context.permissions.includes('operations:read') && (
          <Link href="/inbox" className={link}>
            WhatsApp inbox
          </Link>
        )}
      </nav>
      <header className="rounded-3xl bg-slate-900 px-6 py-7 text-white">
        <p className="text-sm text-teal-200">{context.organisationName}</p>
        <h1 className="mt-2 text-3xl font-semibold">
          {followUps ? 'Follow-ups due' : 'Assigned patient requests'}
        </h1>
        <p className="mt-2 text-sm text-slate-200">
          {followUps
            ? 'Oldest updates first. Open the patient record to document a follow-up.'
            : 'Your most recently updated requests appear first. Only records with current access are shown.'}
        </p>
      </header>
      {partial && (
        <p role="alert">Some requests could not be loaded. Refresh before relying on this list.</p>
      )}
      {!partial && !cards.some(Boolean) && <p>No accessible requests on this page.</p>}
      {cards.map((card) =>
        !card || card === 'unavailable' ? null : (
          <article
            key={card.id}
            className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border bg-white p-5"
          >
            <div>
              <h2 className="font-semibold">{card.label}</h2>
              <p className="mt-1 text-sm text-slate-600">
                {card.state.toLowerCase().replaceAll('_', ' ')} · Updated{' '}
                {new Date(card.changed).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST
              </p>
            </div>
            <Link
              prefetch={false}
              href={'/provider/patients/' + encodeURIComponent(card.person) + '#journey-' + card.id}
              className={link}
            >
              Open request →
            </Link>
          </article>
        )
      )}
      <nav aria-label="Pages" className="flex gap-3">
        {current > 1 && (
          <Link className={link} href={root + '?page=' + (current - 1)}>
            Previous
          </Link>
        )}
        {rows.length > limit && (
          <Link className={link} href={root + '?page=' + (current + 1)}>
            Next
          </Link>
        )}
      </nav>
      {!followUps && context.permissions.includes('operations:write') && <PatientEntry />}
    </main>
  );
}
