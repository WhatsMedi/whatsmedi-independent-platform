'use client';

import { Prescription, type Attachment } from './prescription';
import Link from 'next/link';
import { FormEvent, useRef, useEffect, useState } from 'react';

type RequestOptions = {
  bindings: Array<{ bindingId: string }>;
  catalogue: Array<{ catalogueId: string; prescriptionRequired: boolean }>;
};

export function SeekerPharmacyRequest({
  repeat,
}: {
  repeat?: { origin: 'REFILL' | 'REORDER'; sourceOrderId: string; bindingId: string };
}) {
  const retry = useRef<{ payload: string; key: string } | null>(null);
  const lockedBinding = repeat?.bindingId;
  const [options, setOptions] = useState<RequestOptions | null>(null);
  const [bindingId, setBindingId] = useState('');
  const [attachment, setAttachment] = useState<Attachment | null>(null);
  const [uploading, setUploading] = useState(false);
  function changeFile(file: Attachment | null) {
    setAttachment(file);
    setConsentAcknowledged(false);
    if (!file)
      setItems((previous) =>
        previous.filter((id) =>
          options?.catalogue.some((i) => i.catalogueId === id && !i.prescriptionRequired)
        )
      );
  }
  const [items, setItems] = useState<string[]>([]);
  const [consentAcknowledged, setConsentAcknowledged] = useState(false);
  const [status, setStatus] = useState('Loading only authorised pharmacy request choices…');
  const [submitted, setSubmitted] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void fetch('/api/v1/whatsmedi/pharmacy/request-options', { cache: 'no-store' })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error ?? 'Request choices are unavailable');
        if (
          lockedBinding &&
          !data.bindings.some((row: { bindingId: string }) => row.bindingId === lockedBinding)
        )
          throw Error('This pharmacy connection is no longer available.');
        setOptions(data);
        setBindingId(lockedBinding ?? data.bindings[0]?.bindingId ?? '');
        setStatus(
          data.bindings.length
            ? 'Choose only the permitted catalogue items for your authorised pharmacy connection.'
            : 'No verified pharmacy connection is available for this account. No request can be created.'
        );
      })
      .catch((error) =>
        setStatus(error instanceof Error ? error.message : 'Request choices are unavailable')
      );
  }, [lockedBinding]);

  const toggleItem = (catalogueId: string) => {
    setItems((current) =>
      current.includes(catalogueId)
        ? current.filter((item) => item !== catalogueId)
        : [...current, catalogueId]
    );
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy || submitted) return;
    if (uploading) return;
    if (attachment && attachment.expiresAt <= Date.now()) {
      changeFile(null);
      setStatus('Upload permission expired. Attach your prescription again.');
      return;
    }
    if (!bindingId || !items.length || !consentAcknowledged) {
      setStatus(
        'Select an authorised pharmacy connection, at least one permitted item, and acknowledge the review boundary.'
      );
      return;
    }
    setBusy(true);
    try {
      const payload = JSON.stringify({
        bindingId,
        items,
        repeat,
        documentId: attachment?.documentId,
      });
      if (retry.current?.payload !== payload) retry.current = { payload, key: crypto.randomUUID() };
      const key = retry.current.key;
      const response = await fetch('/api/v1/whatsmedi/pharmacy/requests', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'idempotency-key': key },
        body: JSON.stringify({
          bindingId,
          items,
          documentIds: attachment ? [attachment.documentId] : [],
          uploadGrant: attachment?.uploadGrant,
          ...(repeat
            ? {
                ...repeat,
                sourceRequestId: repeat.sourceOrderId,
                currentNeedConfirmed: true,
                idempotencyKey: key,
              }
            : {}),
        }),
      });
      const data = await response.json();
      if (!response.ok || !data.accepted) throw new Error(data.error ?? 'Request was not accepted');
      if (typeof data.requestId !== 'string' || !data.requestId) {
        setStatus(
          'Request received. No tracking reference was returned. Check My orders before submitting again.'
        );
        setSubmitted('orders');
        return;
      }
      setSubmitted('request/' + encodeURIComponent(data.requestId));
      setStatus(
        `Request ${data.requestId} was queued for pharmacist review. Availability, price, payment and fulfilment have not been confirmed.`
      );
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Request was not accepted');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="min-h-screen bg-slate-50 px-5 py-8 text-slate-900">
      <section className="mx-auto max-w-3xl space-y-5 rounded-3xl border bg-white p-7 shadow-sm">
        <header>
          <p className="text-sm font-medium text-teal-700">WhatsMedi Pharmacy™ · Secure Request</p>
          <h1 className="mt-2 text-3xl font-semibold">Request permitted pharmacy items</h1>
          <p className="mt-3 text-slate-600">
            Select items for pharmacist review. Availability and payment are confirmed separately.
          </p>
        </header>
        <form className="space-y-5" onSubmit={submit}>
          {options?.bindings.length ? (
            <fieldset>
              <legend className="font-medium">Authorised pharmacy connection</legend>
              <select
                disabled={!!lockedBinding || uploading || busy || !!submitted}
                className="mt-2 w-full rounded border p-3"
                value={bindingId}
                onChange={(event) => {
                  changeFile(null);
                  setItems([]);
                  setBindingId(event.target.value);
                }}
              >
                {options.bindings.map((binding) => (
                  <option key={binding.bindingId} value={binding.bindingId}>
                    Verified pharmacy connection · {binding.bindingId.slice(0, 8)}
                  </option>
                ))}
              </select>
            </fieldset>
          ) : null}
          {bindingId && options?.catalogue.some((i) => i.prescriptionRequired) && (
            <Prescription
              key={bindingId}
              bindingId={bindingId}
              disabled={busy || !!submitted}
              onBusy={setUploading}
              onChange={changeFile}
            />
          )}
          <fieldset>
            <legend className="font-medium">Permitted catalogue items</legend>
            {options?.catalogue.length ? (
              <div className="mt-2 space-y-2">
                {options.catalogue.map((item) => (
                  <label
                    className="flex items-center gap-3 rounded border p-3"
                    key={item.catalogueId}
                  >
                    <input
                      checked={items.includes(item.catalogueId)}
                      disabled={
                        (item.prescriptionRequired && !attachment) ||
                        uploading ||
                        busy ||
                        !!submitted
                      }
                      onChange={() => toggleItem(item.catalogueId)}
                      type="checkbox"
                    />
                    <span>{item.catalogueId}</span>
                    {item.prescriptionRequired ? (
                      <small className="text-amber-700">
                        {attachment ? 'Prescription attached' : 'Cleared prescription required'}
                      </small>
                    ) : null}
                  </label>
                ))}
              </div>
            ) : (
              <p className="mt-2 rounded bg-slate-50 p-3 text-sm text-slate-600">
                No permitted catalogue items are available for this account.
              </p>
            )}
          </fieldset>
          <label className="flex gap-3 text-sm text-slate-700">
            <input
              disabled={busy || !!submitted}
              checked={consentAcknowledged}
              onChange={(event) => setConsentAcknowledged(event.target.checked)}
              type="checkbox"
            />
            I understand a pharmacist must review this request; no order, payment, price,
            availability or fulfilment is confirmed by submission.
          </label>
          <button
            className="rounded bg-teal-700 px-4 py-3 font-medium text-white disabled:opacity-50"
            disabled={
              uploading ||
              busy ||
              !!submitted ||
              !options?.bindings.length ||
              !options.catalogue.length
            }
            type="submit"
          >
            {busy ? 'Submitting securely…' : 'Submit for pharmacist review'}
          </button>
        </form>
        <p className="text-sm text-slate-600" role="status">
          {status}
        </p>
        {submitted && (
          <Link
            className="inline-flex rounded-xl border px-4 py-3 text-teal-800"
            href={'/pharmacy/' + submitted}
          >
            {submitted === 'orders' ? 'My orders' : 'Track this request'}
          </Link>
        )}
      </section>
    </main>
  );
}
