'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

type Review = {
  id: string;
  label: string;
  status: string;
  paused: boolean;
  expires: string | null;
  missing: string[];
  approved: string[];
};

const endpoint = '/api/provider/credential-review';

export function VerificationQueue({ revision }: { revision: number }) {
  const [items, setItems] = useState<Review[]>([]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [active, select] = useState('');
  const [reason, setReason] = useState('');
  const generation = useRef(0);
  const saving = useRef(false);
  const refresh = useCallback(async () => {
    const current = ++generation.current;
    setItems([]);
    select('');
    setReason('');
    setBusy(true);
    try {
      const res = await fetch(endpoint + '?view=verification', {
        cache: 'no-store',
        signal: AbortSignal.timeout(15000),
      });
      if (!res.ok) throw new Error();
      const body = await res.json();
      if (!Array.isArray(body.data)) throw new Error();
      if (generation.current === current) setItems(body.data);
    } catch {
      if (generation.current === current)
        setMessage('Could not load provider verification. Refresh to try again.');
    } finally {
      if (generation.current === current) setBusy(false);
    }
  }, []);
  useEffect(() => {
    void refresh();
    return () => {
      generation.current++;
    };
  }, [refresh, revision]);

  async function decide(item: Review, action: 'verify_provider' | 'suspend_provider') {
    if (saving.current || busy || !reason.trim()) return;
    const label = action === 'verify_provider' ? 'Verify' : 'Suspend';
    if (
      !window.confirm(label + ' ' + item.label + ' (' + item.id + ')? This decision is recorded.')
    )
      return;
    saving.current = true;
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, providerId: item.id, reason: reason.trim() }),
        signal: AbortSignal.timeout(20000),
      });
      setMessage(
        response.ok
          ? 'Provider decision recorded.'
          : 'Decision declined. Check the current credentials and your permissions.'
      );
    } catch {
      setMessage('Could not confirm the decision. Check the refreshed status before trying again.');
    } finally {
      await refresh();
      saving.current = false;
    }
  }

  return (
    <section className="mt-6 space-y-4 border-t pt-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-semibold">Provider verification</h3>
        <button
          type="button"
          className="rounded-lg border px-4 py-2"
          disabled={busy}
          onClick={() => {
            setMessage('');
            void refresh();
          }}
        >
          Refresh providers
        </button>
      </div>
      <p className="text-sm text-slate-600">
        Review each required credential before verifying. Verification does not publish a listing or
        enable regulated services.
      </p>
      <p role="status">
        {busy
          ? 'Updating provider list…'
          : message || (!items.length ? 'No other providers available for review.' : '')}
      </p>
      {items.map((item) => (
        <article key={item.id} className="space-y-2 rounded-xl bg-slate-50 p-4 text-sm">
          <p className="font-semibold">
            {item.label} · {item.status.replaceAll('_', ' ')} {item.paused && ' · paused'}
          </p>
          <p className="break-all">Provider {item.id}</p>
          {item.expires && <p>Verification expires {new Date(item.expires).toLocaleString()}</p>}
          <p>Approved credentials · {item.approved.join(', ').replaceAll('_', ' ') || 'None'}</p>
          {!!item.missing.length && (
            <p>Outstanding · {item.missing.join(', ').replaceAll('_', ' ')}</p>
          )}
          {active !== item.id ? (
            <button
              type="button"
              disabled={busy}
              className="font-semibold text-teal-800 underline"
              onClick={() => {
                select(item.id);
                setReason('');
              }}
            >
              Review decision
            </button>
          ) : (
            <div className="space-y-3">
              <label>
                Decision reason
                <textarea
                  className="mt-1 block w-full rounded-lg border bg-white p-3"
                  value={reason}
                  maxLength={500}
                  disabled={busy}
                  onChange={(e) => setReason(e.target.value)}
                />
              </label>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  disabled={
                    busy ||
                    !reason.trim() ||
                    item.paused ||
                    item.missing.length > 0 ||
                    !item.approved.length
                  }
                  className="rounded-lg bg-teal-800 px-4 py-2 text-white disabled:opacity-40"
                  onClick={() => void decide(item, 'verify_provider')}
                >
                  Verify provider
                </button>
                <button
                  type="button"
                  disabled={busy || !reason.trim() || item.status === 'suspended'}
                  className="rounded-lg border border-red-700 px-4 py-2 text-red-800 disabled:opacity-40"
                  onClick={() => void decide(item, 'suspend_provider')}
                >
                  Suspend verification
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    select('');
                    setReason('');
                  }}
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </article>
      ))}
    </section>
  );
}
