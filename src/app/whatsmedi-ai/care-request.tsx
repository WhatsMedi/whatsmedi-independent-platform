'use client';

import { CareReferral } from '@/components/care-referral';
import { useRef, useState } from 'react';
import type { SeekerProviderStatus } from '@/whatsmedi/carenetwork/seeker-return';

const button =
  'min-h-11 rounded-xl border border-teal-700 px-4 text-sm font-semibold text-teal-800 disabled:opacity-50';

export function CareRequest({ id }: { id: string }) {
  const url = '/api/seeker/requests/' + encodeURIComponent(id);
  const [status, setStatus] = useState<SeekerProviderStatus | null>(null);
  const [draft, setDraft] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const pending = useRef<{ body: string; key: string } | null>(null);

  async function update(send: boolean) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setNotice('');
    let recorded = false;
    try {
      if (send) {
        const question = status?.clarification;
        if (
          !status ||
          !question ||
          question.replyRecorded ||
          question.state !== 'awaiting_seeker_reply' ||
          !draft.trim()
        )
          return;
        const body = JSON.stringify({
          clarificationId: question.id,
          version: status.version,
          reply: draft.trim(),
        });
        if (pending.current?.body !== body) pending.current = { body, key: crypto.randomUUID() };
        const response = await fetch(url + '/clarification', {
          method: 'POST',
          credentials: 'same-origin',
          cache: 'no-store',
          body,
          headers: { 'Content-Type': 'application/json', 'Idempotency-Key': pending.current.key },
          signal: AbortSignal.timeout(20000),
        });
        if (!response.ok) {
          if ([401, 403, 404, 409].includes(response.status)) {
            setStatus(null);
            setDraft('');
            pending.current = null;
            setNotice('Access or request status changed. Reload the request before replying.');
          } else setNotice('Could not confirm your reply. Refresh the request before retrying.');
          return;
        }
        recorded = true;
        setStatus(null);
        setDraft('');
        pending.current = null;
      }
      const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(15000) });
      if (!res.ok) throw new Error();
      const current: SeekerProviderStatus = await res.json();
      if (
        current.requestId !== id ||
        !Number.isInteger(current.version) ||
        typeof current.message !== 'string' ||
        typeof current.state !== 'string' ||
        (current.clarification &&
          (typeof current.clarification.id !== 'string' ||
            typeof current.clarification.question !== 'string'))
      )
        throw new Error();
      if (
        current.version !== status?.version ||
        current.clarification?.id !== status?.clarification?.id ||
        current.clarification?.replyRecorded
      ) {
        setDraft('');
        pending.current = null;
      }
      setStatus(current);
      if (recorded) setNotice('Your reply was recorded.');
    } catch {
      setStatus(null);
      setNotice(
        recorded
          ? 'Your reply was recorded. Reload for the latest status.'
          : send
            ? 'Reply status unknown. Reload the request before retrying.'
            : 'Request details unavailable. Check your sign-in and try again.'
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  const question = status?.clarification;
  return (
    <div className="mt-3 space-y-3" aria-busy={busy}>
      <button type="button" disabled={busy} className={button} onClick={() => void update(false)}>
        {busy ? 'Please wait…' : status ? 'Refresh request' : 'View request'}
      </button>
      {status && (
        <div className="space-y-3 rounded-xl bg-teal-50 p-4 text-sm">
          <p className="font-semibold capitalize">{status.state.replaceAll('_', ' ')}</p>
          <p>{status.message}</p>
          {status.followUp && (
            <p>
              Follow-up · {new Date(status.followUp.scheduledAt).toLocaleString()} ·{' '}
              {status.followUp.status.replaceAll('_', ' ')}
            </p>
          )}
          {['accepted', 'completed'].includes(status.state) && <CareReferral id={id} />}
          {question && (
            <div className="space-y-2">
              {!status.message.includes(question.question) && <p>{question.question}</p>}
              {question.replyRecorded || question.state === 'seeker_replied' ? (
                <p>Reply recorded</p>
              ) : (
                question.state === 'awaiting_seeker_reply' && (
                  <form
                    className="space-y-3"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void update(true);
                    }}
                  >
                    <label className="block font-medium">
                      Your reply to the provider
                      <textarea
                        className="mt-2 block w-full rounded-lg border bg-white p-3"
                        rows={3}
                        disabled={busy}
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                        required
                        maxLength={2000}
                      />
                    </label>
                    <button className={button} disabled={busy || !draft.trim()}>
                      Send reply
                    </button>
                  </form>
                )
              )}
            </div>
          )}
        </div>
      )}
      {notice && (
        <p role="status" className="text-sm">
          {notice}
        </p>
      )}
    </div>
  );
}
