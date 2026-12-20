'use client';

import { VerificationQueue } from './verification-queue';
import { useCallback, useEffect, useState } from 'react';

type Decision = 'approve' | 'reject' | 'request_correction';
type Credential = {
  id: string;
  provider_id: string;
  credential_type: string;
  status: string;
  submitted_at: string;
  reviewer_reason?: string | null;
};

function displayType(value: string) {
  return value.replaceAll('_', ' ');
}

/**
 * This is deliberately a thin client for the existing account-scoped review
 * contract. The server remains authoritative for reviewer role, independent
 * review, tenant scope, private-object retrieval, audit, and decision state.
 */
export function ProviderCredentialReviewQueue() {
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<Credential[]>([]);
  const [reason, setReason] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/provider/credential-review', {
        cache: 'no-store',
        credentials: 'same-origin',
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message ?? 'Reviewer access is required.');
      setItems(body.data ?? []);
    } catch (caught) {
      setItems([]);
      setError(caught instanceof Error ? caught.message : 'Reviewer queue is unavailable.');
    } finally { setLoading(false); }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function decide(documentId: string, decision: Decision) {
    const value = reason[documentId]?.trim() ?? '';
    if (!value) {
      setError('A review reason is required for every decision.');
      return;
    }
    setBusy(documentId);
    setError('');
    setMessage('');
    try {
      const response = await fetch('/api/provider/credential-review', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ documentId, decision, reason: value }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message ?? 'Review could not be recorded.');
      setReason({});
      setRevision(value => value + 1);
      setMessage('Decision recorded in the provider audit trail.');
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Review could not be recorded.');
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="wm-card" aria-labelledby="provider-credential-review-title">
      <div className="wm-row">
        <div>
          <p className="wm-eyebrow">AUTHORISED REVIEW</p>
          <h2 id="provider-credential-review-title">Provider credential queue</h2>
        </div>
        <button type="button" disabled={busy !== null || loading} onClick={() => void load()}>
          Refresh queue
        </button>
      </div>
      <p>
        Only an independent account owner or administrator can inspect and decide
        these private submissions. A decision does not publish a provider or
        enable regulated services.
      </p>
      {error && <p className="wm-error" role="alert">{error}</p>}
      {message && <p className="wm-success" role="status">{message}</p>}
      {loading && <p role="status">Loading documents…</p>}
      {!loading && !error && items.length === 0 && <p>No pending provider credentials are available for your reviewer identity.</p>}
      {items.map((item) => (
        <article className="wm-workspace" key={item.id}>
          <div className="wm-row">
            <strong>{displayType(item.credential_type)}</strong>
            <span className="wm-badge">{item.status.replaceAll('_', ' ')}</span>
          </div>
          <p>Submitted {new Date(item.submitted_at).toLocaleString()} · Provider {item.provider_id}</p>
          {item.reviewer_reason && <p>Previous review note: {item.reviewer_reason}</p>}
          <p>
            <a
              href={`/api/provider/credentials?documentId=${encodeURIComponent(item.id)}&review=1`}
              target="_blank"
              rel="noreferrer"
            >
              Open secure document
            </a>
          </p>
          <label>
            Review reason
            <textarea maxLength={500}
              value={reason[item.id] ?? ''}
              onChange={(event) => setReason((current) => ({ ...current, [item.id]: event.target.value }))}
              placeholder="Record the evidence and reason for this decision"
              disabled={busy !== null || loading}
              required
            />
          </label>
          <div className="wm-actions">
            <button type="button" disabled={busy !== null || loading} onClick={() => void decide(item.id, 'approve')}>Approve</button>
            <button type="button" disabled={busy !== null || loading} onClick={() => void decide(item.id, 'request_correction')}>Request correction</button>
            <button type="button" disabled={busy !== null || loading} onClick={() => void decide(item.id, 'reject')}>Reject</button>
          </div>
        </article>
      ))}
      <VerificationQueue revision={revision} />
    </section>
  );
}
