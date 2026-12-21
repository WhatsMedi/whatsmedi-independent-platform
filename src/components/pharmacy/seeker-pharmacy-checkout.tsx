'use client';

import { QuoteDecision } from './quote-decision';
import { useEffect, useState } from 'react';
import {
  PharmacyEmptyState,
  PharmacyPageHeader,
  PharmacyPageShell,
  PharmacyStateBadge,
  PharmacyTimeline,
} from './pharmacy-page-primitives';

type ReadModel = {
  request?: { id: string };
  projection?: { state?: string };
  quotes?: Array<{
    reference: string;
    version: number;
    totalMinor: number;
    currency: string;
    status: string;
    expiresAt?: string;
  }>;
  paymentState?: string;
  fulfilmentStage?: string | null;
  timeline?: Array<{ state: string; occurredAt?: string }>;
};

export function SeekerPharmacyCheckout({ requestId }: { requestId: string }) {
  const [model, setModel] = useState<ReadModel | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    fetch(`/api/v1/whatsmedi/pharmacy/requests/${encodeURIComponent(requestId)}`)
      .then((response) => (response.ok ? response.json() : Promise.reject()))
      .then(setModel)
      .catch(() => setError(true));
  }, [requestId]);
  if (error)
    return (
      <PharmacyPageShell>
        <PharmacyPageHeader
          title="Checkout"
          purpose="Your authorised Pharmacy checkout could not be loaded."
        />
        <PharmacyEmptyState message="Checkout is unavailable until the request can be verified." />
      </PharmacyPageShell>
    );
  if (!model)
    return (
      <PharmacyPageShell>
        <PharmacyPageHeader title="Checkout" purpose="Loading the authorised request state." />
      </PharmacyPageShell>
    );
  const quote = model.quotes?.at(-1);
  return (
    <PharmacyPageShell>
      <PharmacyPageHeader
        title="Checkout"
        purpose="Confirm only the persisted Pharmacy quote and payment state."
      />
      <div className="grid gap-4">
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-sm text-slate-600">Request {model.request?.id ?? requestId}</p>
          <div className="mt-3 flex items-center justify-between">
            <span className="text-sm text-slate-700">Current state</span>
            <PharmacyStateBadge state={model.projection?.state ?? 'PENDING'} />
          </div>
          {quote ? (
            <p className="mt-3 text-sm text-slate-700">
              Quote v{quote.version}: {quote.currency} {quote.totalMinor / 100} · {quote.status}
            </p>
          ) : (
            <PharmacyEmptyState message="No persisted quote is available yet." />
          )}
          <p className="mt-3 text-sm text-slate-700">
            Payment: {(model.paymentState ?? 'UNAVAILABLE').replaceAll('_', ' ')}
            {model.fulfilmentStage && (
              <> · Delivery: {model.fulfilmentStage.replaceAll('_', ' ')}</>
            )}
          </p>
        </section>{' '}
        {quote && model.request?.id === requestId && model.projection?.state === 'QUOTED' && (
          <QuoteDecision
            key={requestId + ':' + quote.version + ':' + quote.reference}
            requestId={requestId}
            quote={quote}
          />
        )}
        <PharmacyTimeline
          items={(model.timeline ?? []).map(
            (item) => `${item.state}${item.occurredAt ? ` · ${item.occurredAt}` : ''}`
          )}
        />
      </div>
    </PharmacyPageShell>
  );
}
