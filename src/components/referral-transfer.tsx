'use client';
import { useState } from 'react';
type State = {
  id?: string;
  decision?: string;
  label?: string;
  targets?: { label: string; id: string }[];
  items?: { id: string; category: string; decision: string; consent_at: string }[];
};
export function ReferralTransfer({
  id,
  provider = false,
  canWrite = false,
}: {
  id?: string;
  provider?: boolean;
  canWrite?: boolean;
}) {
  const [data, setData] = useState<State>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [target, setTarget] = useState('');
  const [consent, setConsent] = useState(false);
  const inbox = provider && !id;
  const button = 'rounded-lg border bg-white px-3 py-2 text-teal-800 disabled:opacity-50';
  async function run(action: string, reference = id) {
    if (busy) return;
    setBusy(true);
    setError(false);
    try {
      const res = await fetch('/api/care/transfers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, id: reference, provider, target, consent }),
        signal: AbortSignal.timeout(15000),
      });
      if (!res.ok) throw Error();
      setData(await res.json());
    } catch {
      setError(true);
      setData(undefined);
    } finally {
      setBusy(false);
      setConsent(false);
      setTarget('');
    }
  }
  return (
    <section className="space-y-3 rounded-xl border bg-white p-4 text-sm">
      <h3 className="font-semibold">{inbox ? 'Incoming referrals' : 'Referral transfer'}</h3>
      <button
        type="button"
        disabled={busy}
        className={button}
        onClick={() => run(inbox ? 'inbox' : 'options')}
      >
        {busy
          ? 'Loading…'
          : data
            ? 'Refresh'
            : inbox
              ? 'View referrals'
              : provider
                ? 'View transfer status'
                : 'Choose provider or check status'}
      </button>
      {error && <p role="alert">Unable to confirm this referral. Refresh before trying again.</p>}
      {data?.items && (
        <>
          <p>
            Up to 100 requests, prioritizing pending decisions. Acceptance does not book an
            appointment.
          </p>
          {!data.items.length && <p>No referrals available.</p>}
          {data.items.map((r) => (
            <article key={r.id} className="space-y-2 border-t py-2">
              <p>
                {r.category.replaceAll('_', ' ')} · {r.decision} ·{' '}
                {new Date(r.consent_at).toLocaleDateString()}
              </p>
              <p className="break-all">Reference {r.id}</p>
              {canWrite && r.decision === 'pending' && (
                <div className="flex gap-2">
                  {['accepted', 'declined'].map((a) => (
                    <button
                      key={a}
                      type="button"
                      className={button}
                      disabled={busy}
                      onClick={() => run(a, r.id)}
                    >
                      {a === 'accepted' ? 'Accept referral' : 'Decline referral'}
                    </button>
                  ))}
                </div>
              )}
            </article>
          ))}
        </>
      )}
      {data?.decision && (
        <>
          <p>
            {data.label} · {data.decision}
          </p>
          <p className="break-all">Reference {data.id}</p>
          {!provider && data.decision !== 'withdrawn' && (
            <button
              type="button"
              className={button}
              disabled={busy}
              onClick={() => run('withdraw')}
            >
              Withdraw referral
            </button>
          )}
        </>
      )}
      {provider && !inbox && data && !data.decision && <p>Patient has not sent a referral.</p>}
      {data?.targets &&
        (!data.targets.length ? (
          <p>No verified recipient available for this service.</p>
        ) : (
          <div className="space-y-3">
            <select
              className="block w-full rounded-lg border p-3"
              aria-label="Receiving provider"
              disabled={busy}
              value={target}
              onChange={(e) => {
                setTarget(e.target.value);
                setConsent(false);
              }}
            >
              <option value="">Choose receiving provider</option>
              {data.targets.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
            <label className="block">
              <input
                type="checkbox"
                checked={consent}
                disabled={busy || !target}
                onChange={(e) => setConsent(e.target.checked)}
              />{' '}
              I agree to share the service category, date and referral reference with the selected
              provider. My current provider can see the recipient and decision. No records or
              contact details will be sent.
            </label>
            <button
              type="button"
              className={button}
              disabled={busy || !target || !consent}
              onClick={() => run('send')}
            >
              Send referral
            </button>
          </div>
        ))}
    </section>
  );
}
