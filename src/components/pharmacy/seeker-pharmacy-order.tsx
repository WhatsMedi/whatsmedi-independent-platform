'use client';

import { OnlinePayment } from './online-payment';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  PharmacyEmptyState,
  PharmacyPageHeader,
  PharmacyPageShell,
  PharmacyStateBadge,
  PharmacyTimeline,
} from './pharmacy-page-primitives';

type Model = {
  onlinePayment?: boolean;
  request?: { id: string };
  projection?: { state?: string };
  paymentState?: string;
  fulfilmentStage?: string | null;
  quotes?: Array<{ version: number; totalMinor: number; currency: string; status: string }>;
  timeline?: Array<{ state: string; occurredAt?: string }>;
};

export function SeekerPharmacyOrder({
  orderId,
  tracking = false,
}: {
  orderId: string;
  tracking?: boolean;
}) {
  const [model, setModel] = useState<Model | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    fetch(`/api/v1/whatsmedi/pharmacy/requests/${encodeURIComponent(orderId)}`)
      .then((response) => (response.ok ? response.json() : Promise.reject()))
      .then(setModel)
      .catch(() => setError(true));
  }, [orderId]);
  if (error)
    return (
      <PharmacyPageShell>
        <PharmacyPageHeader title={tracking ? 'Track order' : 'Order details'} />
        <PharmacyEmptyState message="This order is unavailable or not authorised for this account." />
      </PharmacyPageShell>
    );
  if (!model)
    return (
      <PharmacyPageShell>
        <PharmacyPageHeader
          title={tracking ? 'Track order' : 'Order details'}
          purpose="Loading the authorised transaction state."
        />
      </PharmacyPageShell>
    );
  const accepted = model.quotes
    ?.filter((quote) => quote.status.toUpperCase() === 'ACCEPTED')
    .at(-1);
  return (
    <PharmacyPageShell>
      <PharmacyPageHeader
        title={tracking ? 'Track order' : 'Order details'}
        purpose="Review your order status and timeline."
      />
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <p className="text-sm text-slate-600">Order {model.request?.id ?? orderId}</p>
        <div className="mt-3 flex items-center justify-between">
          <span className="text-sm text-slate-700">Current state</span>
          <PharmacyStateBadge state={model.projection?.state ?? 'PENDING'} />
        </div>
        <p className="mt-3 text-sm text-slate-700">
          Payment: {(model.paymentState ?? 'UNAVAILABLE').replaceAll('_', ' ')}
          {model.fulfilmentStage && <> · Delivery: {model.fulfilmentStage.replaceAll('_', ' ')}</>}
        </p>
        {accepted ? (
          <p className="mt-2 text-sm text-slate-700">
            Accepted quote v{accepted.version}: {accepted.currency} {accepted.totalMinor / 100}
          </p>
        ) : null}
      </section>
      {model.onlinePayment &&
        model.request?.id === orderId &&
        accepted?.currency === 'INR' &&
        Number.isSafeInteger(accepted.totalMinor) &&
        accepted.totalMinor >= 100 &&
        model.projection?.state === 'ORDERED' &&
        model.paymentState === 'EXTERNAL_CONFIRMATION_REQUIRED' && (
          <OnlinePayment requestId={orderId} amount={accepted.totalMinor} />
        )}
      <div className="mt-6">
        <PharmacyTimeline
          items={(model.timeline ?? []).map(
            (event) => `${event.state}${event.occurredAt ? ` · ${event.occurredAt}` : ''}`
          )}
        />
      </div>
      <nav className="mt-6 flex gap-4 text-teal-800 underline">
        <Link href="/pharmacy/orders">All orders</Link>
        {!tracking && (
          <Link href={'/pharmacy/orders/' + encodeURIComponent(orderId) + '/track'}>
            Track order
          </Link>
        )}
        {model.projection?.state === 'COMPLETED' && (
          <Link href={'/pharmacy/reorder/' + encodeURIComponent(orderId)}>Reorder</Link>
        )}
      </nav>
    </PharmacyPageShell>
  );
}
