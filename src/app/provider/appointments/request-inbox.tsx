'use client';
import { CareReferral } from '@/components/care-referral';
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { ProviderRequest, ProviderState } from '@/whatsmedi/carenetwork/service';
export function RequestInbox({
  requests,
  canWrite = false,
}: {
  requests: ProviderRequest[];
  canWrite?: boolean;
}) {
  return (
    <div className="space-y-4">
      {requests.length === 0 ? (
        <p>No assigned requests.</p>
      ) : (
        requests.map((request) => (
          <RequestCard
            key={request.requestId + ':' + request.version}
            request={request}
            canWrite={canWrite}
          />
        ))
      )}
    </div>
  );
}

/** The intake inbox deliberately exposes only the first provider decision. */
export function providerInboxActions(
  request: Pick<ProviderRequest, 'state' | 'reservationExpired'>
): Array<Extract<ProviderState, 'accepted' | 'rejected'>> {
  return request.state === 'reserved' && !request.reservationExpired
    ? ['accepted', 'rejected']
    : [];
}

function RequestCard({ request, canWrite }: { request: ProviderRequest; canWrite: boolean }) {
  const router = useRouter();
  const [evidence, setEvidence] = useState('');
  const [question, setQuestion] = useState('');
  const [saved, setSaved] = useState(false);
  const extended = request.clarification !== undefined;
  type Choice = ProviderState | 'clarify';
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const [message, setMessage] = useState('');
  const [command, setCommand] = useState<{
    state: Choice;
    question: string;
    key: string;
    evidence: string;
  } | null>(null);
  async function decide(state: Choice) {
    if (saved || !evidence.trim() || (state === 'clarify' && !question.trim())) return;
    if (
      state === 'completed' &&
      !window.confirm('Confirm that care has been completed and the evidence is recorded?')
    )
      return;
    if (
      (state === 'cancelled' || state === 'failed') &&
      !window.confirm('Mark this request as ' + state + '?')
    )
      return;
    if (inFlight.current) return;
    inFlight.current = true;
    const current =
      command?.state === state && command.evidence === evidence && command.question === question
        ? command
        : { state, key: crypto.randomUUID(), evidence, question };
    setCommand(current);
    setBusy(true);
    try {
      const response = await fetch('/api/provider/requests', {
        method: 'POST',
        signal: AbortSignal.timeout(15000),
        headers: {
          'content-type': 'application/json',
          'idempotency-key': current.key,
        },
        body: JSON.stringify({
          requestId: request.requestId,
          version: request.version,
          ...(state === 'clarify'
            ? { action: 'REQUEST_CLARIFICATION', clarification: { question: question.trim() } }
            : state === 'completed'
              ? { action: 'COMPLETE' }
              : state === 'cancelled' || state === 'failed'
                ? { action: 'UPDATE_STATUS', status: state.toUpperCase() }
                : { state }),
          evidence: evidence.trim(),
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error?.message ?? 'Decision was not recorded');
      setSaved(true);
      setMessage(
        state === 'accepted'
          ? 'Request accepted. Care has not been marked completed.'
          : state === 'clarify'
            ? 'Clarification requested.'
            : 'Request ' + state + '.'
      );
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to record decision');
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }
  const actions = providerInboxActions(request);
  return (
    <article
      id={'request-' + request.requestId}
      className="scroll-mt-6 space-y-3 rounded border p-5"
    >
      <h2 className="font-semibold">
        {request.startsAt} ({request.timezone})
      </h2>
      <p>
        State: {request.state}
        {request.reservationExpired ? ' — reservation expired' : ''}
      </p>
      <p className="text-sm">Request {request.requestId}</p>
      {request.clarification && (
        <div className="space-y-1 rounded-lg bg-slate-50 p-4">
          <p>Question · {request.clarification.question}</p>
          <p>
            {request.clarification.status === 'seeker_replied'
              ? 'Reply · ' + (request.clarification.reply ?? 'Unavailable')
              : 'Waiting for a reply'}
          </p>
        </div>
      )}
      {canWrite && !saved && (actions.length > 0 || (extended && request.state === 'accepted')) && (
        <>
          <label className="block">
            Decision / evidence reference
            <input
              className="mt-1 block w-full rounded border p-2"
              value={evidence}
              onChange={(e) => setEvidence(e.target.value)}
              disabled={busy}
            />
          </label>
          {extended &&
            request.state === 'reserved' &&
            request.clarification?.status !== 'awaiting_seeker_reply' && (
              <details className="rounded-lg border p-3">
                <summary>Ask for clarification</summary>
                <label className="mt-3 block">
                  Question for the patient
                  <textarea
                    className="block w-full rounded border p-2"
                    maxLength={1000}
                    disabled={busy}
                    value={question}
                    onChange={(e) => setQuestion(e.target.value)}
                  />
                </label>
                <button
                  type="button"
                  className="mt-2 rounded border px-3 py-2 disabled:opacity-50"
                  disabled={busy || !question.trim() || !evidence.trim()}
                  onClick={() => decide('clarify')}
                >
                  Send question
                </button>
              </details>
            )}
          <div className="flex flex-wrap gap-3">
            {extended && request.state === 'accepted' && (
              <button
                type="button"
                className="rounded border px-3 py-2 disabled:opacity-50"
                disabled={busy || !evidence.trim()}
                onClick={() => decide('completed')}
              >
                Record completion
              </button>
            )}
            {extended &&
              (['cancelled', 'failed'] as const).map((state) => (
                <button
                  key={state}
                  type="button"
                  className="rounded border px-3 py-2 disabled:opacity-50"
                  disabled={busy || !evidence.trim()}
                  onClick={() => decide(state)}
                >
                  {state === 'cancelled' ? 'Cancel request' : 'Record failure'}
                </button>
              ))}
            {actions.map((state) => (
              <button
                className="rounded border px-3 py-2 disabled:opacity-50"
                key={state}
                disabled={busy || !evidence.trim()}
                onClick={() => decide(state)}
              >
                {state === 'accepted' ? 'Accept' : 'Reject'}
              </button>
            ))}
          </div>
        </>
      )}
      <p role="status">{message}</p>
      {canWrite && ['accepted', 'completed'].includes(request.state) && (
        <CareReferral provider id={request.requestId} />
      )}
    </article>
  );
}
