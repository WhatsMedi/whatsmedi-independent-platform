'use client';
import { useRef, useState } from 'react';
export type Attachment = { documentId: string; uploadGrant: string; expiresAt: number };
const base = '/api/v1/whatsmedi/pharmacy/';
export function Prescription({
  bindingId,
  disabled,
  onChange,
  onBusy,
}: {
  bindingId: string;
  disabled: boolean;
  onChange: (file: Attachment | null) => void;
  onBusy: (busy: boolean) => void;
}) {
  const [pending, setPending] = useState<Attachment>();
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  async function check(file: Attachment) {
    const res = await fetch(base + 'prescriptions/status', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...file, bindingId }),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok || file.expiresAt <= Date.now()) throw Error();
    const { status } = await res.json();
    if (status === 'CLEAN') {
      onChange(file);
      setPending(undefined);
      setMessage('Scan cleared. This prescription will be included for pharmacist review.');
    } else if (status === 'QUARANTINED') {
      setPending(file);
      setMessage(
        'Waiting for the scan. Check again before ' +
          new Date(file.expiresAt).toLocaleTimeString() +
          '.'
      );
    } else {
      setPending(undefined);
      setMessage('File rejected. Choose another file.');
    }
  }
  async function run(file?: File) {
    if (lock.current || disabled) return;
    lock.current = true;
    onBusy(true);
    setBusy(true);
    onChange(null);
    try {
      if (!file) {
        if (pending) await check(pending);
        return;
      }
      setPending(undefined);
      if (
        file.size < 1 ||
        file.size > 6291456 ||
        !['application/pdf', 'image/png', 'image/jpeg'].includes(file.type)
      ) {
        setMessage('Choose a PDF, PNG or JPEG up to 6 MB.');
        return;
      }
      setMessage('Uploading privately for scanning…');
      const grant = await fetch(base + 'upload-grants', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bindingId }),
        signal: AbortSignal.timeout(15000),
      });
      if (!grant.ok) throw Error();
      const { token, expiresAt, requestId } = await grant.json();
      const form = new FormData();
      form.set('file', file);
      form.set('bindingId', bindingId);
      form.set('uploadGrant', token);
      const upload = await fetch(base + 'prescriptions', {
        method: 'POST',
        body: form,
        signal: AbortSignal.timeout(60000),
      });
      if (!upload.ok) throw Error();
      const data = await upload.json();
      if (data.requestId !== requestId || !data.documentId) throw Error();
      const ref = { uploadGrant: token, documentId: data.documentId, expiresAt };
      setPending(ref);
      await check(ref);
    } catch {
      setMessage(
        'Scan clearance unavailable. No file attached. Retry the check or upload again if expired.'
      );
    } finally {
      lock.current = false;
      onBusy(false);
      setBusy(false);
    }
  }
  return (
    <fieldset disabled={disabled || busy} className="space-y-3 rounded-xl border p-4 text-sm">
      <legend>Private prescription</legend>
      <p>
        Choosing a file sends it for scanning. Only a cleared file can be attached. The pharmacist
        must still review it.
      </p>
      <input
        aria-label="Upload prescription"
        type="file"
        accept="image/png,image/jpeg,application/pdf"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) void run(file);
        }}
      />
      <p role="status">{message}</p>
      {pending && (
        <button className="underline" type="button" onClick={() => run()}>
          Check scan
        </button>
      )}
      {message && (
        <button
          className="ml-3 underline"
          type="button"
          onClick={() => {
            setPending(undefined);
            setMessage('');
            onChange(null);
          }}
        >
          Exclude file
        </button>
      )}
    </fieldset>
  );
}
