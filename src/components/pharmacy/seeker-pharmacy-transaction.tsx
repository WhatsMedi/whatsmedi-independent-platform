'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  PharmacyEmptyState,
  PharmacyPageHeader,
  PharmacyPageShell,
  PharmacyStateBadge,
} from './pharmacy-page-primitives';

type TransactionReadback = {
  projection?: { state?: string };
  request?: { id?: string };
  paymentState?: string;
  quotes?: unknown[];
  timeline?: { eventId: string; state: string }[];
};

export function SeekerPharmacyTransaction({ requestId }: { requestId: string }) {
  const [data, setData] = useState<TransactionReadback | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    void fetch(`/api/v1/whatsmedi/pharmacy/requests/${encodeURIComponent(requestId)}`, {
      cache: 'no-store',
    })
      .then(async (r) => {
        const body = await r.json();
        if (!r.ok) throw new Error(body.error ?? 'Request unavailable');
        setData(body);
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Request unavailable'));
  }, [requestId]);
  return (
    <PharmacyPageShell>
      <PharmacyPageHeader
        eyebrow="WhatsMedi Pharmacy · Secure request"
        title="Request status"
        purpose="Only the signed-in seeker’s authorised Pharmacy transaction is shown."
      />
      {error ? (
        <PharmacyEmptyState message={error} />
      ) : !data ? (
        <PharmacyEmptyState message="Loading authorised request state…" />
      ) : (
        <>
          <PharmacyStateBadge state={data.projection?.state ?? 'PENDING'} />
          <dl className="mt-6 grid gap-3 rounded-2xl border border-slate-200 bg-white p-5 text-sm">
            <div>
              <dt className="font-medium text-slate-500">Request</dt>
              <dd>{data.request?.id}</dd>
            </div>
            <div>
              <dt className="font-medium text-slate-500">Payment</dt>
              <dd>{data.paymentState}</dd>
            </div>
            <div>
              <dt className="font-medium text-slate-500">Quote versions</dt>
              <dd>{data.quotes?.length ?? 0}</dd>
            </div>
          </dl>
          {data.projection?.state === 'QUOTED' && data.request?.id === requestId && (
            <Link
              className="mt-4 inline-block rounded-xl bg-teal-800 px-4 py-3 text-white"
              href={'/pharmacy/checkout/' + encodeURIComponent(requestId)}
            >
              Review latest quote
            </Link>
          )}
          <h2 className="mt-8 text-lg font-semibold">Timeline</h2>
          {data.timeline?.length ? (
            <ol className="mt-3 grid gap-2">
              {data.timeline.map((item) => (
                <li key={item.eventId} className="rounded-xl border border-slate-200 p-3 text-sm">
                  {item.state}
                </li>
              ))}
            </ol>
          ) : (
            <div className="mt-3">
              <PharmacyEmptyState message="No persisted timeline events are available yet." />
            </div>
          )}
        </>
      )}
    </PharmacyPageShell>
  );
}
