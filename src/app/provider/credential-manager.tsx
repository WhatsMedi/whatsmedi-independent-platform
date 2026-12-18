'use client';

import { useEffect, useMemo, useState } from 'react';
import { PROVIDER_TYPE_REGISTRY, type ProviderType } from '@/whatsmedi/provider-experience/provider-type-registry';
import { DigitalPresencePreview } from '@/whatsmedi/provider-experience/digital-presence-preview';

type DocumentRecord = { id: string; credential_type: string; status: string; submitted_at: string; reviewed_at: string | null; reviewer_reason: string | null };
type Activation = { provider_type: ProviderType; lifecycle_state: string; verification_status?: string; public_listing_enabled: boolean; regulated_services_enabled: boolean; documents: DocumentRecord[] };

function displayCredential(value: string) {
  return value.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function ProviderCredentialManager({ organisationName }: { organisationName?: string }) {
  const [activation, setActivation] = useState<Activation | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [credentialType, setCredentialType] = useState('');
  const [message, setMessage] = useState('Loading credential requirements…');
  const [busy, setBusy] = useState(false);

  async function load() {
    const response = await fetch('/api/provider/activation', { cache: 'no-store' });
    if (!response.ok) throw new Error('Credential status is unavailable.');
    const json = await response.json();
    const data = json.data ?? json;
    setActivation(data);
    const first = PROVIDER_TYPE_REGISTRY[data.provider_type as ProviderType]?.credentials[0] ?? '';
    setCredentialType((current) => current || first);
    setMessage('');
  }

  useEffect(() => { void load().catch((error: Error) => setMessage(error.message)); }, []);
  const requirements = useMemo(() => activation ? PROVIDER_TYPE_REGISTRY[activation.provider_type]?.credentials ?? [] : [], [activation]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || !credentialType) return setMessage('Choose a required document and a PDF, PNG or JPEG file.');
    setBusy(true); setMessage('Uploading securely…');
    const form = new FormData(); form.set('credentialType', credentialType); form.set('file', file);
    try {
      const response = await fetch('/api/provider/credentials', { method: 'POST', body: form, headers: { 'Idempotency-Key': crypto.randomUUID() } });
      const json = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(json.error?.message ?? 'Upload could not be completed.');
      setFile(null); setMessage('Document submitted for independent review.');
      await load();
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Upload could not be completed.'); }
    finally { setBusy(false); }
  }

  return (
    <section className="rounded-2xl border bg-white p-6" aria-labelledby="credential-heading">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h2 id="credential-heading" className="text-xl font-semibold">Credential review</h2><p className="mt-1 text-sm text-slate-600">Private documents are reviewed by an independently authorized account reviewer. Uploading a file does not verify a licence or enable public listing.</p></div>
        {activation && <span className="rounded-full bg-slate-100 px-3 py-1 text-sm">Activation: {activation.lifecycle_state.replaceAll('_', ' ')}</span>}
      </div>
      {activation && <form className="mt-5 grid gap-4 sm:grid-cols-2" onSubmit={submit}>
        <label className="grid gap-1 text-sm font-medium">Required document<select className="rounded border p-2" value={credentialType} onChange={(event) => setCredentialType(event.target.value)}>{requirements.map((item) => <option key={item} value={item}>{displayCredential(item)}</option>)}</select></label>
        <label className="grid gap-1 text-sm font-medium">Private file<input className="rounded border p-2" type="file" accept="application/pdf,image/png,image/jpeg" onChange={(event) => setFile(event.target.files?.[0] ?? null)} /></label>
        <p className="text-sm text-slate-500 sm:col-span-2">PDF, PNG or JPEG only; maximum 5 MB. Original filenames and public URLs are not used.</p>
        <div className="sm:col-span-2"><button className="rounded bg-teal-700 px-4 py-2 text-white disabled:opacity-60" disabled={busy || !requirements.length} type="submit">{busy ? 'Submitting…' : 'Submit for review'}</button></div>
      </form>}
      {message && <p className="mt-4 text-sm" role="status">{message}</p>}
      {activation && <div className="mt-6"><h3 className="font-medium">Submission history</h3>{activation.documents.length ? <ul className="mt-3 space-y-2">{activation.documents.map((document) => <li className="rounded border p-3 text-sm" key={document.id}><strong>{displayCredential(document.credential_type)}</strong> — {document.status.replaceAll('_', ' ')}<br /><span className="text-slate-500">Submitted {new Date(document.submitted_at).toLocaleString()}</span>{document.reviewer_reason && <p className="mt-1 text-slate-700">Reviewer note: {document.reviewer_reason}</p>}</li>)}</ul> : <p className="mt-2 text-sm text-slate-500">No credential documents have been submitted yet.</p>}</div>}
      {activation && organisationName && <DigitalPresencePreview organisationName={organisationName} activation={activation} />}
      {activation && <p className="mt-5 text-sm text-slate-600">Public listing: {activation.public_listing_enabled ? 'enabled' : 'disabled'} · Regulated services: {activation.regulated_services_enabled ? 'enabled' : 'disabled'}.</p>}
    </section>
  );
}
