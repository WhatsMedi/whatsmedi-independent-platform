'use client';
import { useState, useRef } from 'react';
type Family = {
  userId: string;
  owner: boolean;
  grants: {
    id: string;
    incoming: boolean;
    member: string;
    status: string;
    expires: string | null;
  }[];
};
export function FamilyAccess() {
  const [data, setData] = useState<Family>();
  const [member, setMember] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const retry = useRef<{
    action: string;
    id: string;
    member: string;
    expiry: number;
    key: string;
  } | null>(null);
  async function run(action = 'list', id = '') {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setMessage('');
    try {
      const path = '/api/seeker/family';
      if (action !== 'list') {
        const old = retry.current;
        if (!old || old.id !== id || old.action !== action || old.member !== member)
          retry.current = {
            action,
            id,
            member,
            expiry: Date.now() + 30 * 86400000,
            key: crypto.randomUUID(),
          };
        const res = await fetch(path, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(retry.current),
          signal: AbortSignal.timeout(15000),
        });
        if (!res.ok) throw Error();
        const result = await res.json();
        retry.current = null;
        if (action === 'read') {
          setMessage(
            'Latest request updates for ' +
              id.slice(0, 8) +
              ' · ' +
              (result.rows
                .map(
                  (r: { state: string; updated_at: string }) =>
                    new Date(r.updated_at).toLocaleDateString() + ' ' + r.state
                )
                .join(' · ') || 'No updates')
          );
          return;
        }
        setMember('');
      }
      const res = await fetch(path, { cache: 'no-store', signal: AbortSignal.timeout(15000) });
      if (!res.ok) throw Error();
      setData(await res.json());
      if (action !== 'list') setMessage('Family access updated.');
    } catch {
      setData(undefined);
      setMessage('Could not confirm family access. Refresh before retrying.');
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  const style = 'rounded-xl border px-3 py-2 text-teal-800 disabled:opacity-50';
  return (
    <section className="mt-5 space-y-3 rounded-2xl border bg-white p-5 text-sm">
      <h2 className="font-semibold">Family access</h2>
      <p>
        Share provider request status and update dates with another member of your account. Medical
        documents and messages stay private.
      </p>
      <button disabled={busy} className={style} onClick={() => run()}>
        {busy ? 'Loading…' : data ? 'Refresh access' : 'Manage access'}
      </button>
      {data && (
        <>
          <p className="break-all">Your member ID · {data.userId}</p>
          {data.owner && (
            <form
              className="flex flex-wrap gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                void run('invite');
              }}
            >
              <input
                required
                aria-label="Family member ID"
                placeholder="Family member ID"
                disabled={busy}
                className="rounded-xl border p-2"
                value={member}
                onChange={(e) => setMember(e.target.value.trim())}
              />
              <button disabled={busy} className={style}>
                Invite for 30 days
              </button>
            </form>
          )}
          {data.grants.length === 0 && <p>No invitations or active shares.</p>}
          {data.grants.map((g) => (
            <div key={g.id} className="space-y-2 border-t pt-3 break-all">
              <p>
                {g.id.slice(0, 8)} · {g.incoming ? 'From' : 'To'} {g.member} · {g.status}{' '}
                {g.expires && new Date(g.expires).toLocaleString()}
              </p>
              {g.incoming
                ? g.status !== 'expired' && (
                    <button
                      disabled={busy}
                      className={style}
                      onClick={() => run(g.status === 'pending' ? 'accept' : 'read', g.id)}
                    >
                      {g.status === 'pending' ? 'Accept invitation' : 'View request updates'}
                    </button>
                  )
                : data.owner && (
                    <button disabled={busy} className={style} onClick={() => run('revoke', g.id)}>
                      Stop sharing
                    </button>
                  )}
            </div>
          ))}
        </>
      )}
      <p role="status">{message}</p>
    </section>
  );
}
