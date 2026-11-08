'use client';
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import type {
  ProviderRequest,
  ProviderState,
} from '@/whatsmedi/carenetwork/service';
export function RequestInbox({ requests }: { requests: ProviderRequest[] }) {
  return (
    <div className="space-y-4">
      {requests.length === 0 ? (
        <p>No assigned requests.</p>
      ) : (
        requests.map((request) => (
          <RequestCard
            key={request.requestId + ':' + request.version}
            request={request}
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

function RequestCard({ request }: { request: ProviderRequest }) {
  const router = useRouter();
  const [evidence, setEvidence] = useState('');
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const [message, setMessage] = useState('');
  const [command, setCommand] = useState<{
    state: ProviderState;
    key: string;
    evidence: string;
  } | null>(null);
  async function decide(state: ProviderState) {
    if (inFlight.current) return;
    inFlight.current = true;
    const current =
      command?.state === state && command.evidence === evidence
        ? command
        : { state, key: crypto.randomUUID(), evidence };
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
          state,
          evidence,
        }),
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error?.message ?? 'Decision was not recorded');
      setMessage(state === 'accepted' ? 'Request accepted. Care has not been marked completed.' : 'Request rejected.');
      router.refresh();
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : 'Unable to record decision'
      );
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }
  const actions = providerInboxActions(request);
  return (
    <article className="space-y-3 rounded border p-5">
      <h2 className="font-semibold">
        {request.startsAt} ({request.timezone})
      </h2>
      <p>
        State: {request.state}
        {request.reservationExpired ? ' — reservation expired' : ''}
      </p>
      <p className="text-sm">Request {request.requestId}</p>
      {actions.length > 0 && (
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
          <div className="flex gap-3">
            {actions.map((state) => (
              <button
                className="rounded border px-3 py-2 disabled:opacity-50"
                key={state}
                disabled={busy || !evidence.trim()}
                onClick={() => decide(state)}
              >
                {state === 'accepted'
                  ? 'Accept'
                  : 'Reject'}
              </button>
            ))}
          </div>
        </>
      )}
      <p role="status">{message}</p>
    </article>
  );
}
