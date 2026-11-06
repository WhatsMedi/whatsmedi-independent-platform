'use client';

import { FormEvent, useEffect, useState } from 'react';

type RequestOptions = {
  bindings: Array<{ bindingId: string }>;
  catalogue: Array<{ catalogueId: string; prescriptionRequired: boolean }>;
};

export function SeekerPharmacyRequest() {
  const [options, setOptions] = useState<RequestOptions | null>(null);
  const [bindingId, setBindingId] = useState('');
  const [items, setItems] = useState<string[]>([]);
  const [consentAcknowledged, setConsentAcknowledged] = useState(false);
  const [status, setStatus] = useState('Loading only authorised pharmacy request choices…');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void fetch('/api/v1/whatsmedi/pharmacy/request-options', { cache: 'no-store' })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error ?? 'Request choices are unavailable');
        setOptions(data);
        setBindingId(data.bindings[0]?.bindingId ?? '');
        setStatus(data.bindings.length ? 'Choose only the permitted catalogue items for your authorised pharmacy connection.' : 'No verified pharmacy connection is available for this account. No request can be created.');
      })
      .catch((error) => setStatus(error instanceof Error ? error.message : 'Request choices are unavailable'));
  }, []);

  const toggleItem = (catalogueId: string) => {
    setItems((current) => current.includes(catalogueId) ? current.filter((item) => item !== catalogueId) : [...current, catalogueId]);
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!bindingId || !items.length || !consentAcknowledged) {
      setStatus('Select an authorised pharmacy connection, at least one permitted item, and acknowledge the review boundary.');
      return;
    }
    setBusy(true);
    try {
      const response = await fetch('/api/v1/whatsmedi/pharmacy/requests', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'idempotency-key': crypto.randomUUID() },
        body: JSON.stringify({ bindingId, items, documentIds: [] }),
      });
      const data = await response.json();
      if (!response.ok || !data.accepted) throw new Error(data.error ?? 'Request was not accepted');
      setStatus(`Request ${data.requestId} was queued for pharmacist review. Availability, price, payment and fulfilment have not been confirmed.`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Request was not accepted');
    } finally {
      setBusy(false);
    }
  };

  return <main className="min-h-screen bg-slate-50 px-5 py-8 text-slate-900"><section className="mx-auto max-w-3xl space-y-5 rounded-3xl border bg-white p-7 shadow-sm"><header><p className="text-sm font-medium text-teal-700">WhatsMedi Pharmacy™ · Secure Request</p><h1 className="mt-2 text-3xl font-semibold">Request permitted pharmacy items</h1><p className="mt-3 text-slate-600">This account-only form uses the canonical WhatsMedi pharmacy request service. It does not collect prescription files here, expose a pharmacy inbox, create an order, or confirm availability, payment or fulfilment.</p></header><p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Prescription submission remains a separate private-storage and scan-gated flow. It is unavailable until those controls are accepted in the active environment.</p><form className="space-y-5" onSubmit={submit}>{options?.bindings.length ? <fieldset><legend className="font-medium">Authorised pharmacy connection</legend><select className="mt-2 w-full rounded border p-3" value={bindingId} onChange={(event) => setBindingId(event.target.value)}>{options.bindings.map((binding) => <option key={binding.bindingId} value={binding.bindingId}>Verified pharmacy connection · {binding.bindingId.slice(0, 8)}</option>)}</select></fieldset> : null}<fieldset><legend className="font-medium">Permitted catalogue items</legend>{options?.catalogue.length ? <div className="mt-2 space-y-2">{options.catalogue.map((item) => <label className="flex items-center gap-3 rounded border p-3" key={item.catalogueId}><input checked={items.includes(item.catalogueId)} disabled={item.prescriptionRequired || busy} onChange={() => toggleItem(item.catalogueId)} type="checkbox" /><span>{item.catalogueId}</span>{item.prescriptionRequired ? <small className="text-amber-700">Prescription required — secure upload gate unavailable</small> : null}</label>)}</div> : <p className="mt-2 rounded bg-slate-50 p-3 text-sm text-slate-600">No permitted catalogue items are available for this account.</p>}</fieldset><label className="flex gap-3 text-sm text-slate-700"><input checked={consentAcknowledged} onChange={(event) => setConsentAcknowledged(event.target.checked)} type="checkbox" />I understand a pharmacist must review this request; no order, payment, price, availability or fulfilment is confirmed by submission.</label><button className="rounded bg-teal-700 px-4 py-3 font-medium text-white disabled:opacity-50" disabled={busy || !options?.bindings.length || !options.catalogue.length} type="submit">{busy ? 'Submitting securely…' : 'Submit for pharmacist review'}</button></form><p className="text-sm text-slate-600" role="status">{status}</p></section></main>;
}
