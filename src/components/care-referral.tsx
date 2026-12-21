'use client';
import { ReferralTransfer } from './referral-transfer';
import { useState } from 'react';
const label = (value: string) => value.toLowerCase().replaceAll('_', ' ');
export function CareReferral({ id, provider = false }: { id: string; provider?: boolean }) {
  const [data, setData] = useState<{
    category: string | null;
    state: string | null;
    choices: string[];
  }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  async function run(action: string, category?: string) {
    if (busy) return;
    setBusy(true);
    setError(false);
    try {
      const res = await fetch('/api/care/referrals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, id, provider, category }),
        signal: AbortSignal.timeout(15000),
      });
      if (!res.ok) throw Error();
      setData(await res.json());
    } catch {
      setData(undefined);
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  const button = 'rounded-xl border px-3 py-2 text-teal-800 bg-white disabled:opacity-50';
  return (
    <section className="mt-4 space-y-3 text-sm">
      <button type="button" disabled={busy} className={button} onClick={() => run('read')}>
        {busy ? 'Loading…' : data ? 'Refresh referral' : 'Check referral'}
      </button>
      {error && <p role="alert">Could not confirm the referral. Refresh to check again.</p>}
      {data && (
        <>
          <p>
            A suggestion is private until the patient chooses a recipient and sends a referral. No
            appointment is booked.
          </p>
          {data.category && data.state ? (
            <>
              <p className="font-medium capitalize">
                {label(data.category)} · {label(data.state)}
              </p>
              {data.state === 'interested' && <ReferralTransfer id={id} provider={provider} />}
              {!provider && data.state === 'suggested' && (
                <div className="flex gap-2">
                  <button
                    type="button"
                    className={button}
                    disabled={busy}
                    onClick={() => run('interested')}
                  >
                    Discuss with my provider
                  </button>
                  <button
                    type="button"
                    className={button}
                    disabled={busy}
                    onClick={() => run('declined')}
                  >
                    Decline
                  </button>
                </div>
              )}
            </>
          ) : provider && data.choices.length ? (
            <form
              className="flex flex-wrap gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                void run('suggest', String(new FormData(e.currentTarget).get('category')));
              }}
            >
              <select required defaultValue="" name="category" aria-label="Referral category">
                <option value="">Select service</option>
                {data.choices.map((c) => (
                  <option key={c} value={c}>
                    {label(c)}
                  </option>
                ))}
              </select>
              <button className={button} disabled={busy}>
                Suggest to patient
              </button>
            </form>
          ) : (
            <p>No referral available.</p>
          )}
        </>
      )}
    </section>
  );
}
