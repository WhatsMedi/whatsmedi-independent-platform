'use client';
import { useRef, useState } from 'react';
type Checkout = new (options: Record<string, unknown>) => { open: () => void };
async function loadCheckout() {
  const host = window as Window & { Razorpay?: Checkout };
  if (!host.Razorpay)
    await new Promise<void>((resolve, reject) => {
      const tag = document.createElement('script');
      tag.src = 'https://checkout.razorpay.com/v1/checkout.js';
      tag.referrerPolicy = 'no-referrer';
      const timer = window.setTimeout(() => {
        tag.remove();
        reject(Error());
      }, 15000);
      tag.onload = () => {
        window.clearTimeout(timer);
        resolve();
      };
      tag.onerror = () => {
        window.clearTimeout(timer);
        tag.remove();
        reject(Error());
      };
      document.head.appendChild(tag);
    });
  if (!host.Razorpay) throw Error();
  return host.Razorpay;
}
export function OnlinePayment({ requestId, amount }: { requestId: string; amount: number }) {
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  async function run(action: 'start' | 'status') {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setMessage('');
    try {
      const Checkout = action === 'start' ? await loadCheckout() : undefined;
      const res = await fetch('/api/v1/whatsmedi/pharmacy/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requestId, amount, action }),
        signal: AbortSignal.timeout(30000),
      });
      const data = await res.json();
      if (!res.ok) throw Error();
      if (data.paid) {
        window.location.reload();
        return;
      }
      if (data.pending) {
        setMessage('Payment is pending. Check again before making another payment.');
        return;
      }
      if (!Checkout) {
        setMessage('Payment has not been confirmed. If charged, contact support before retrying.');
        return;
      }
      if (!data.order || !data.key || data.amount !== amount) throw Error();
      new Checkout({
        key: data.key,
        order_id: data.order,
        amount,
        currency: 'INR',
        name: 'WhatsMedi',
        handler: () => void run('status'),
        modal: { ondismiss: () => void run('status') },
      }).open();
    } catch {
      setMessage('Online payment unavailable. If charged, check payment status before retrying.');
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <section className="my-4 space-y-3 rounded-xl border bg-white p-4 text-sm">
      <p>
        Razorpay handles payment details. Starting online checkout reserves this order for online
        payment.
      </p>
      <button
        disabled={busy}
        className="rounded-xl bg-teal-800 px-4 py-3 text-white"
        onClick={() => run('start')}
      >
        Pay INR {(amount / 100).toFixed(2)}
      </button>
      <button disabled={busy} className="ml-3 underline" onClick={() => run('status')}>
        Check payment
      </button>
      <p role="status">{message}</p>
    </section>
  );
}
