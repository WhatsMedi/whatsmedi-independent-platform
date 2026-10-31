'use client';
import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
export function ServiceForm({
  providerId,
  clinicId,
}: {
  providerId: string;
  clinicId: string;
}) {
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    const name = new FormData(event.currentTarget).get('name');
    try {
      const response = await fetch('/api/v1/crm/journeys', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': crypto.randomUUID(),
        },
        body: JSON.stringify({
          operation: 'service',
          payload: { providerId, clinicId, name },
        }),
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error?.message ?? 'Service could not be saved');
      setMessage('Service is available for care coordination.');
      router.refresh();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Service unavailable');
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="space-y-4 rounded-xl border p-5">
      <label>
        Service name
        <input
          name="name"
          required
          className="mt-2 block w-full rounded border p-2"
        />
      </label>
      <button disabled={busy} className="rounded bg-teal-700 p-2 text-white">
        Add clinic service
      </button>
      <p role="status">{message}</p>
    </form>
  );
}
