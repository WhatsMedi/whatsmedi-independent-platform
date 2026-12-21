'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

type Quote = {
  reference: string;
  version: number;
  currency: string;
  totalMinor: number;
  status: string;
  expiresAt?: string;
};

export function QuoteDecision({ requestId, quote }: { requestId: string; quote: Quote }) {
  const router = useRouter();
  const key = useRef('');
  const lock = useRef(false);
  const [message, setMessage] = useState('');
  const [pending, setPending] = useState(false);
  const [saved, setSaved] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const expiry = Date.parse(quote.expiresAt ?? '');
  if (
    quote.status !== 'OFFERED' ||
    quote.currency !== 'INR' ||
    !Number.isSafeInteger(quote.totalMinor) ||
    quote.totalMinor <= 0 ||
    !Number.isInteger(quote.version) ||
    quote.version < 1 ||
    !quote.reference ||
    !Number.isFinite(expiry)
  )
    return null;
  async function submit() {
    if (!accepted || lock.current || saved) return;
    if (expiry <= Date.now()) {
      setMessage('This quote has expired. Request a new one.');
      return;
    }
    lock.current = true;
    setPending(true);
    try {
      key.current ||= crypto.randomUUID();
      const res = await fetch('/api/v1/whatsmedi/pharmacy/customer-quote-acceptances', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key.current },
        body: JSON.stringify({ requestId, reference: quote.reference, version: quote.version }),
        signal: AbortSignal.timeout(20000),
      });
      const body = await res.json();
      if (
        !res.ok ||
        body.externalPaymentRequired !== true ||
        ['DEAD', 'UNRESOLVED'].includes(body.status)
      )
        throw new Error();
      setSaved(true);
      setMessage(
        'Acceptance submitted. Check request status for confirmation. No payment was taken.'
      );
    } catch {
      setMessage('Acceptance could not be confirmed. Check request status before trying again.');
    } finally {
      lock.current = false;
      setPending(false);
    }
  }
  return (
    <section className="space-y-3 rounded-xl border p-5 text-sm">
      <h2 className="font-semibold">Review pharmacy quote {quote.reference}</h2>
      <p>Valid until {new Date(expiry).toLocaleString()}</p>
      {!saved && (
        <>
          <label className="flex items-start gap-2">
            <input
              type="checkbox"
              checked={accepted}
              disabled={pending}
              onChange={(e) => setAccepted(e.target.checked)}
            />
            I accept quote v{quote.version} for INR {(quote.totalMinor / 100).toFixed(2)}. Payment
            is separate.
          </label>
          <button
            disabled={!accepted || pending}
            onClick={submit}
            className="rounded-xl bg-teal-800 px-4 py-3 text-white disabled:opacity-50"
          >
            Accept quote
          </button>
        </>
      )}
      <p role="status">{message}</p>
      <button
        className="text-teal-800 underline"
        onClick={() => router.push('/pharmacy/request/' + encodeURIComponent(requestId))}
      >
        Check request status
      </button>
    </section>
  );
}
