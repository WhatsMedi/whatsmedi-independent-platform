'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { OrderSummary } from '@/whatsmedi/pharmacy-bridge/order-history';
import { SeekerPharmacyRequest } from '@/components/pharmacy/seeker-pharmacy-request';
import {
  PharmacyEmptyState,
  PharmacyPageHeader,
  PharmacyPageShell,
  PharmacyStateBadge,
} from '@/components/pharmacy/pharmacy-page-primitives';

export function PharmacyOrdersPage({
  mode,
  orderId,
}: { mode?: 'REFILL' | 'REORDER'; orderId?: string } = {}) {
  const [orders, setOrders] = useState<OrderSummary[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [selected, setSelected] = useState<OrderSummary>();
  const [confirmed, setConfirmed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/v1/whatsmedi/pharmacy/orders', { cache: 'no-store', signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw Error();
        const data = await response.json();
        if (!Array.isArray(data.orders)) throw Error();
        setOrders(data.orders);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, []);
  if (mode && selected && confirmed)
    return (
      <SeekerPharmacyRequest
        repeat={{ origin: mode, sourceOrderId: selected.orderId, bindingId: selected.bindingId }}
      />
    );
  const visible = orders?.filter(
    (o) => !mode || (o.repeatEligible && (!orderId || o.orderId === orderId))
  );
  return (
    <PharmacyPageShell>
      <PharmacyPageHeader
        title={
          mode === 'REFILL' ? 'Start a refill' : mode ? 'Reorder medicines' : 'Pharmacy orders'
        }
        purpose={
          mode
            ? 'Choose a completed order. Select your current items again for a fresh pharmacist review and quote.'
            : 'Orders appear here after you accept a quote.'
        }
      />
      {failed ? (
        <p role="alert">
          We could not load your orders.{' '}
          <button className="underline" onClick={() => window.location.reload()}>
            Try again
          </button>
        </p>
      ) : !visible ? (
        <p role="status">Loading orders…</p>
      ) : !visible.length ? (
        <PharmacyEmptyState
          message={
            mode
              ? 'No eligible completed order was found. You can start a new request.'
              : 'No orders yet.'
          }
        />
      ) : (
        <ul className="space-y-3">
          {visible.map((o) => (
            <li key={o.orderId} className="space-y-3 rounded-xl border bg-white p-5">
              <p>
                Order {o.orderId.slice(0, 8)} · {new Date(o.createdAt).toLocaleDateString()}
              </p>
              <PharmacyStateBadge state={o.state} />
              <div className="flex gap-4 text-teal-800 underline">
                {mode ? (
                  <label>
                    <input
                      type="radio"
                      name="source"
                      checked={selected === o}
                      onChange={() => setSelected(o)}
                    />{' '}
                    Use this order
                  </label>
                ) : (
                  <>
                    <Link href={'/pharmacy/orders/' + o.orderId}>Details</Link>
                    <Link href={'/pharmacy/orders/' + o.orderId + '/track'}>Track</Link>
                    {o.repeatEligible && (
                      <Link href={'/pharmacy/reorder/' + o.orderId}>Reorder</Link>
                    )}
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {selected && (
        <button
          className="mt-4 rounded-xl bg-teal-800 p-3 text-white"
          onClick={() => setConfirmed(true)}
        >
          I confirm my current need. Choose items
        </button>
      )}
      <nav className="mt-6 flex gap-4 text-teal-800 underline">
        <Link href="/pharmacy/request">New request</Link>
        {mode ? (
          <Link href="/pharmacy/orders">All orders</Link>
        ) : (
          <Link href="/pharmacy/refill">Start a refill</Link>
        )}
      </nav>
    </PharmacyPageShell>
  );
}
