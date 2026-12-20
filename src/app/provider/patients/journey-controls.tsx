'use client';
import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

async function command(operation: string, payload: Record<string, unknown>) {
  const response = await fetch('/api/v1/crm/journeys', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Idempotency-Key': crypto.randomUUID(),
    },
    body: JSON.stringify({ operation, payload }),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error?.message ?? 'Request failed');
  return result.data as Record<string, string>;
}
const field = 'block w-full rounded-lg border bg-white p-2';
export function ConsentControls({ personId }: { personId: string }) {
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    const values = Object.fromEntries(new FormData(event.currentTarget));
    try {
      await command(String(values.operation), { ...values, personId });
      setMessage('Consent record saved.');
      router.refresh();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Request failed');
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="space-y-3 rounded-xl border p-4">
      <h3 className="font-semibold">Record patient permission</h3>
      <p className="text-sm text-slate-500">
        Record the patient’s actual permission and evidence. Relationship alone
        does not grant access.
      </p>
      <label>
        Purpose
        <select className={field} name="purpose">
          <option value="care_coordination">Care coordination</option>
          <option value="appointment_booking">Appointment booking</option>
          <option value="follow_up">Follow-up</option>
        </select>
      </label>
      <label>
        Capture channel
        <input className={field} name="channel" required />
      </label>
      <label>
        Consent evidence reference
        <input className={field} name="evidenceReference" required />
      </label>
      <label>
        Decision
        <select className={field} name="operation">
          <option value="consent">Grant</option>
          <option value="revoke">Revoke</option>
        </select>
      </label>
      <button disabled={busy} className="rounded bg-slate-900 p-2 text-white">
        Save permission
      </button>
      <p role="status">{message}</p>
    </form>
  );
}
export function PatientEntry() {
  const [entry, setEntry] = useState<Record<string, string> | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    try {
      setEntry(
        await command(
          'entry',
          Object.fromEntries(new FormData(event.currentTarget))
        )
      );
      setMessage(
        'Patient request registered. Record permission before opening the workspace.'
      );
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Request failed');
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="space-y-4 rounded-2xl border bg-white p-6">
      <h2 className="text-xl font-semibold">Register patient request</h2>
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-3">
        <label>
          Patient name
          <input name="name" className={field} required />
        </label>
        <label>
          Phone
          <input name="phone" type="tel" className={field} required />
        </label>
        <button
          disabled={busy}
          className="self-end rounded bg-teal-700 p-2 text-white"
        >
          Register
        </button>
      </form>
      <p role="status">{message}</p>
      {entry && (
        <>
          <ConsentControls personId={entry.personId} />
          <Link
            className="inline-block text-teal-800"
            href={`/provider/patients/${entry.personId}`}
          >
            Open patient workspace →
          </Link>
        </>
      )}
    </section>
  );
}
const nextStates: Record<string, string[]> = {
  CREATED: ['INTAKE'],
  INTAKE: ['NEED_IDENTIFIED'],
  NEED_IDENTIFIED: ['SERVICE_SELECTED'],
  SERVICE_SELECTED: ['ACTION_PENDING'],
  ACTION_PENDING: ['ACTION_COMPLETED', 'ACTION_FAILED'],
  ACTION_COMPLETED: ['FOLLOW_UP_DUE'],
  ACTION_FAILED: ['FOLLOW_UP_DUE'],
  FOLLOW_UP_DUE: ['FOLLOW_UP_COMPLETED'],
  FOLLOW_UP_COMPLETED: ['OUTCOME_RECORDED'],
  OUTCOME_RECORDED: ['CLOSED'],
  CLOSED: [],
};
export function JourneyControls({
  journeyId,
  state,
  services,
}: {
  journeyId: string;
  state: string;
  services: { id: string; name: string }[];
}) {
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const next = nextStates[state] ?? [];
  async function transition(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    const values = Object.fromEntries(new FormData(event.currentTarget));
    try {
      await command('transition', { ...values, journeyId });
      router.refresh();
      setMessage('Journey updated.');
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Request failed');
    } finally {
      setBusy(false);
    }
  }
  async function communicate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    try {
      await command('communicate', {
        ...Object.fromEntries(new FormData(event.currentTarget)),
        journeyId,
      });
      setMessage(
        'Communication queued. Review and send from the communication action.'
      );
      router.refresh();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Request failed');
    } finally {
      setBusy(false);
    }
  }
  return (
    <section id={'journey-' + journeyId} className="scroll-mt-6 space-y-4 rounded-xl border p-4">
      <h3 className="font-semibold">Journey · {state.replaceAll('_', ' ')}</h3>
      {next.length > 0 && (
        <form onSubmit={transition} className="grid gap-3 sm:grid-cols-2">
          <label>
            Next state
            <select name="state" className={field}>
              {next.map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </label>
          {state === 'INTAKE' && (
            <label>
              Patient need
              <input name="description" className={field} required />
            </label>
          )}
          {state === 'NEED_IDENTIFIED' && (
            <label>
              Service
              <select name="serviceId" className={field} required>
                {services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {['SERVICE_SELECTED', 'ACTION_COMPLETED', 'ACTION_FAILED'].includes(
            state
          ) && (
            <label>
              Scheduled time
              <input
                type="datetime-local"
                name="scheduledAt"
                className={field}
                required
              />
            </label>
          )}
          {['ACTION_PENDING', 'FOLLOW_UP_DUE'].includes(state) && (
            <label>
              Staff evidence reference
              <input name="evidenceReference" className={field} required />
            </label>
          )}
          {state === 'FOLLOW_UP_COMPLETED' && (
            <label>
              Recorded outcome
              <input name="result" className={field} required />
            </label>
          )}
          <button
            disabled={busy}
            className="rounded bg-teal-700 p-2 text-white"
          >
            Save next step
          </button>
        </form>
      )}
      <form onSubmit={communicate} className="grid gap-3 sm:grid-cols-2">
        <label>
          Message
          <textarea name="content" className={field} required />
        </label>
        <label>
          Purpose
          <select name="purpose" className={field}>
            <option value="care_coordination">Care coordination</option>
            <option value="follow_up">Follow-up</option>
          </select>
        </label>
        <button disabled={busy} className="rounded border p-2">
          Queue message for review
        </button>
      </form>
      <p role="status">{message}</p>
    </section>
  );
}
export function SendCommunication({
  journeyId,
  communicationId,
}: {
  journeyId: string;
  communicationId: string;
}) {
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  async function send() {
    setBusy(true);
    try {
      const response = await fetch('/api/v1/crm/communications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ journeyId, communicationId }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error?.message ?? 'Send failed');
      setMessage('Message sent; delivery confirmation is pending.');
      router.refresh();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Send unavailable');
    } finally {
      setBusy(false);
    }
  }
  return (
    <span>
      <button
        disabled={busy}
        onClick={send}
        className="rounded border px-3 py-1"
      >
        Send WhatsApp message
      </button>
      <span role="status">{message}</span>
    </span>
  );
}
