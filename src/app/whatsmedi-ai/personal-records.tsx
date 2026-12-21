'use client';
import Link from 'next/link';
import { FamilyAccess } from './family-access';
import { CareNextStep } from './care-next-step';
import { CareRequest } from './care-request';
import { useEffect, useState } from 'react';
import { PersonalContinuitySetup } from '@/app/seekers/continuity-readback';
import type {
  PersonalRecords,
  PersonalRecordsView,
} from '@/whatsmedi/carenetwork/personal-records';

export function validPersonalRecords(
  value: unknown,
  view: PersonalRecordsView
): value is PersonalRecords {
  if (!value || typeof value !== 'object') return false;
  const data = value as PersonalRecords;
  return (
    data.view === view &&
    typeof data.generatedAt === 'string' &&
    Array.isArray(data.groups) &&
    data.groups.every(
      (group) =>
        typeof group.id === 'string' &&
        typeof group.label === 'string' &&
        typeof group.limited === 'boolean' &&
        Array.isArray(group.items) &&
        group.items.every(
          (item) =>
            typeof item.id === 'string' &&
            typeof item.title === 'string' &&
            typeof item.status === 'string' &&
            typeof item.source === 'string' &&
            (item.verification === undefined || typeof item.verification === 'string') &&
            (item.recordedAt === null || typeof item.recordedAt === 'string')
        )
    )
  );
}
const readable = (value: string) => value.replaceAll('_', ' ');
export function PersonalRecordsPanel({ view }: { view: PersonalRecordsView }) {
  const [attempt, setAttempt] = useState(0);
  return (
    <PersonalRecordsRequest
      key={`${view}:${attempt}`}
      view={view}
      onRetry={() => setAttempt((value) => value + 1)}
    />
  );
}
function PersonalRecordsRequest({
  view,
  onRetry,
}: {
  view: PersonalRecordsView;
  onRetry: () => void;
}) {
  const [state, setState] = useState<'loading' | 'signin' | 'setup' | 'error' | 'ready'>('loading');
  const [data, setData] = useState<PersonalRecords | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    let current = true;
    fetch(`/api/seeker/records?view=${view}`, {
      cache: 'no-store',
      credentials: 'same-origin',
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!current) return;
        if (response.status === 401) {
          setState('signin');
          return;
        }
        if (response.status === 403) {
          setState('setup');
          return;
        }
        if (!response.ok) throw new Error('Records unavailable');
        const value: unknown = await response.json();
        if (!current) return;
        if (!validPersonalRecords(value, view)) throw new Error('Records unavailable');
        setData(value);
        setState('ready');
      })
      .catch(() => {
        if (current) setState('error');
      })
      .finally(() => clearTimeout(timer));
    return () => {
      current = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [view]);
  const label = view === 'health' ? 'My Health' : 'My Care';
  const destination = `/whatsmedi-ai?view=${encodeURIComponent(label)}`;
  return (
    <section className="mx-auto w-full max-w-3xl" aria-label={label}>
      <p className="text-xs font-semibold tracking-widest text-teal-700 uppercase">
        Your private records
      </p>
      <h1 className="mt-3 text-3xl font-medium">{label}</h1>
      <p className="mt-4 text-sm leading-6 text-slate-600">
        {view === 'health'
          ? 'Your diagnostic reports, observations, conditions, medicines, allergies and document details. Records retain their source and verification status; this view does not prescribe or analyse reports.'
          : 'Your recorded care journeys, appointments, follow-ups and outcomes. A pending request remains pending until the responsible provider updates it.'}
      </p>
      {state === 'loading' && (
        <p role="status" aria-busy="true" className="mt-6 rounded-2xl border bg-white p-6">
          Loading your authorised records…
        </p>
      )}
      {state === 'signin' && (
        <div className="mt-6 rounded-2xl border bg-white p-6">
          <h2 className="font-semibold">Sign in to view your records</h2>
          <p className="mt-2 text-sm text-slate-600">
            Only your authenticated personal account can access these records.
          </p>
          <Link
            href={`/login?next=${encodeURIComponent(destination)}`}
            className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-slate-950 px-4 text-sm text-white focus-visible:ring-2 focus-visible:ring-teal-700"
          >
            Sign in
          </Link>
        </div>
      )}
      {state === 'setup' && <PersonalContinuitySetup onReady={onRetry} />}
      {state === 'error' && (
        <div role="alert" className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-6">
          <h2 className="font-semibold">Your records could not be loaded</h2>
          <p className="mt-2 text-sm">This does not mean your health or care history is empty.</p>
          <button
            onClick={onRetry}
            className="mt-4 min-h-11 rounded-xl border bg-white px-4 text-sm focus-visible:ring-2 focus-visible:ring-teal-700"
          >
            Retry
          </button>
        </div>
      )}
      {state === 'ready' && (
        <CareNextStep key={data?.questionProvider ?? 'guided'} provider={data?.questionProvider} />
      )}
      {view === 'care' && (state === 'ready' || state === 'setup') && <FamilyAccess />}
      {view === 'care' && state === 'ready' && (
        <nav
          aria-label="Pharmacy services"
          className="mt-5 flex flex-wrap gap-3 text-sm font-semibold text-teal-800"
        >
          <Link className="rounded-xl border px-4 py-3" href="/pharmacy/request">
            Request medicines
          </Link>
          <Link className="rounded-xl border px-4 py-3" href="/pharmacy/orders">
            My orders
          </Link>
          <Link className="rounded-xl border px-4 py-3" href="/pharmacy/refill">
            Request a refill
          </Link>
        </nav>
      )}
      {state === 'ready' && data && (
        <>
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
            <p>
              Loaded{' '}
              <time dateTime={data.generatedAt}>{new Date(data.generatedAt).toLocaleString()}</time>
            </p>
            <button
              onClick={onRetry}
              className="min-h-11 rounded-lg border bg-white px-4 text-sm text-teal-800 focus-visible:ring-2 focus-visible:ring-teal-700"
            >
              Refresh records
            </button>
          </div>
          <div className="mt-4 grid gap-5">
            {data.groups.map((group) => (
              <section key={group.id} className="rounded-2xl border border-slate-200 bg-white p-6">
                <h2 className="font-semibold">{group.label}</h2>
                {!group.items.length ? (
                  <p className="mt-3 text-sm text-slate-600">
                    No records returned in this category. This does not establish an absence of a
                    condition, medicine or care need.
                  </p>
                ) : (
                  <ul className="mt-4 divide-y divide-slate-100">
                    {group.items.map((item) => (
                      <li key={item.id} className="py-4 first:pt-0">
                        <h3 className="font-medium">{item.title}</h3>
                        <p className="mt-1 text-sm text-slate-600">
                          Recorded status: {readable(item.status)}
                          {item.verification && <> · Verification: {readable(item.verification)}</>}
                        </p>
                        <p className="mt-2 text-xs text-slate-500">
                          Source: {readable(item.source)}
                          {item.recordedAt && (
                            <>
                              {' '}
                              ·{' '}
                              <time dateTime={item.recordedAt}>
                                {new Date(item.recordedAt).toLocaleString()}
                              </time>
                            </>
                          )}
                        </p>
                        {view === 'care' && group.id === 'requests' && <CareRequest id={item.id} />}
                      </li>
                    ))}
                  </ul>
                )}
                {group.limited && (
                  <p className="mt-3 text-xs text-amber-800">
                    Showing the latest 100 records in this category.
                  </p>
                )}
              </section>
            ))}
          </div>
          {view === 'health' && (
            <p className="mt-5 text-sm text-slate-600">
              Document entries show metadata only. Secure upload, file viewing and correction
              submission are not enabled here.
            </p>
          )}
          <Link
            href="/help"
            className="mt-6 inline-flex min-h-11 items-center text-sm text-teal-800 underline"
          >
            Get help with a record
          </Link>
        </>
      )}
    </section>
  );
}
