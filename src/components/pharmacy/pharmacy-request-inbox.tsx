'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';

const stages = [
  'PICKING',
  'PHARMACIST_FINAL_CHECK',
  'INVOICED',
  'PACKED',
  'READY_FOR_DISPATCH',
  'DISPATCHED',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
];
const exceptions = [
  'OUT_OF_STOCK',
  'RX_CLARIFICATION',
  'PAYMENT_FAILED',
  'DELIVERY_FAILED',
  'RTS',
  'RETURNED',
  'SUPPORT_HOLD',
  'CANCELLED',
];
const url = '/api/v1/whatsmedi/pharmacy/provider-actions';
type Assigned = {
  requestId: string;
  state: string;
  sequence: number;
  paymentState?: string;
  fulfilmentStage?: string | null;
  exception?: unknown;
  quote?: {
    reference: string;
    version: number;
    currency: string;
    totalMinor: number;
    status: string;
  } | null;
};
const button = 'rounded-xl border px-4 py-3 text-sm font-medium disabled:opacity-50';
const show = (s: string) => s.replaceAll('_', ' ').toLowerCase();

function PharmacyAction({ item, refresh }: { item: Assigned; refresh: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const lock = useRef(false);
  const pending = useRef<{ body: string; key: string } | null>(null);
  const confirmed = ['COD_CONFIRMED', 'EXTERNAL_CONFIRMED'].includes(item.paymentState ?? '');
  const current = item.fulfilmentStage ? stages.indexOf(item.fulfilmentStage) + 1 : 0;
  const next =
    confirmed &&
    !item.exception &&
    ['ORDERED', 'FULFILMENT', 'PAYMENT_CONFIRMED'].includes(item.state) &&
    (!item.fulfilmentStage || current > 0)
      ? stages[current]
      : undefined;

  async function send(form: HTMLFormElement, kind: 'fulfilment' | 'exception') {
    if (lock.current) return;
    const fields = new FormData(form);
    const reference = String(fields.get('reference') ?? '').trim();
    const reason = String(fields.get('reason') ?? '').trim();
    if (kind === 'fulfilment' && (!next || !reference)) return;
    if (kind === 'exception' && !reason) return;
    const body = JSON.stringify(
      kind === 'fulfilment'
        ? { action: kind, requestId: item.requestId, stage: next, evidence: { reference } }
        : {
            action: kind,
            requestId: item.requestId,
            code: fields.get('code'),
            reason,
            recoverable: fields.get('recoverable') === 'yes',
          }
    );
    if (!window.confirm('Record this action for request ' + item.requestId + '?')) return;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      if (pending.current?.body !== body) pending.current = { body, key: crypto.randomUUID() };
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': pending.current.key },
        body,
        signal: AbortSignal.timeout(20000),
      });
      if (!res.ok || (await res.json()).ok !== true) throw new Error();
      refresh();
    } catch {
      setError('Could not confirm this action. Check the latest request before changing it.');
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <article className="space-y-3 rounded-2xl border bg-white p-5">
      <h2 className="font-semibold break-all">Request {item.requestId}</h2>
      <p className="capitalize">
        {show(item.state)} · {show(item.paymentState ?? 'payment confirmation unavailable')}
      </p>
      {item.quote && (
        <p>
          Quote {item.quote.reference} · v{item.quote.version} · {item.quote.currency}{' '}
          {(item.quote.totalMinor / 100).toFixed(2)} · {item.quote.status}
        </p>
      )}
      {['REQUESTED', 'REVIEWED'].includes(item.state) && !item.quote && (
        <p>No approved price is available. A quote requires the pricing integration.</p>
      )}
      {item.fulfilmentStage && <p>Last recorded step · {show(item.fulfilmentStage)}</p>}
      {next && (
        <form
          className="grid gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void send(e.currentTarget, 'fulfilment');
          }}
        >
          <label>
            Evidence reference for {show(next)}
            <input
              className="mt-2 block w-full rounded-lg border p-3"
              name="reference"
              required
              maxLength={120}
              pattern="[A-Za-z0-9][A-Za-z0-9._]{2,119}"
              placeholder="Internal reference only"
              disabled={busy}
            />
          </label>
          <button className={button} disabled={busy}>
            Record {show(next)}
          </button>
        </form>
      )}
      {!item.exception && !['COMPLETED', 'CANCELLED', 'EXCEPTION'].includes(item.state) && (
        <details>
          <summary className="cursor-pointer text-sm font-semibold text-teal-800">
            Record an exception
          </summary>
          <form
            className="mt-3 grid gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              void send(e.currentTarget, 'exception');
            }}
          >
            <label>
              Issue
              <select className="ml-2 rounded-lg border p-2" name="code" disabled={busy}>
                {exceptions.map((code) => (
                  <option key={code} value={code}>
                    {show(code)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Reason without patient details
              <textarea
                name="reason"
                required
                maxLength={500}
                disabled={busy}
                className="mt-1 block w-full rounded-lg border p-3"
              />
            </label>
            <label>
              Can work resume?
              <select
                className="ml-2 rounded-lg border p-2"
                required
                name="recoverable"
                defaultValue=""
                disabled={busy}
              >
                <option value="">Select</option>
                <option value="yes">Yes</option>
                <option value="no">No</option>
              </select>
            </label>
            <button disabled={busy} className={button}>
              Save exception
            </button>
          </form>
        </details>
      )}
      {error && <p role="alert">{error}</p>}
    </article>
  );
}

export function PharmacyRequestInbox() {
  const [items, setItems] = useState<Assigned[] | null>(null);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState(false);
  const refresh = () => {
    setItems(null);
    setError(false);
    setRevision((n) => n + 1);
  };
  useEffect(() => {
    const ctrl = new AbortController();
    fetch(url, {
      cache: 'no-store',
      signal: AbortSignal.any([ctrl.signal, AbortSignal.timeout(15000)]),
    })
      .then(async (res) => {
        if (!res.ok) throw new Error();
        const data = await res.json();
        if (
          !Array.isArray(data.requests) ||
          !data.requests.every(
            (r: Assigned) => r && typeof r.requestId === 'string' && typeof r.state === 'string'
          )
        )
          throw new Error();
        if (!ctrl.signal.aborted) setItems(data.requests);
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setError(true);
      });
    return () => ctrl.abort();
  }, [revision]);
  return (
    <main className="mx-auto max-w-3xl space-y-5 px-5 py-8">
      <Link href="/provider" className="text-teal-800 underline">
        Provider portal
      </Link>
      <h1 className="text-3xl font-semibold">Pharmacy requests</h1>
      <p>
        Only assigned requests appear here. Payment and final completion require separate
        confirmation.
      </p>
      <button className={button} onClick={refresh} disabled={!items && !error}>
        Refresh requests
      </button>
      {error ? (
        <p role="alert">Could not load requests. Check your pharmacist access and try again.</p>
      ) : !items ? (
        <p role="status">Loading assigned requests…</p>
      ) : !items.length ? (
        <p>No assigned requests.</p>
      ) : (
        items.map((item) => (
          <PharmacyAction
            key={item.requestId + ':' + item.sequence}
            item={item}
            refresh={refresh}
          />
        ))
      )}
    </main>
  );
}
