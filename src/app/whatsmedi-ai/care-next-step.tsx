'use client';

import { useRef, useState } from 'react';

export function CareNextStep({ provider }: { provider?: string }) {
  const [question, setQuestion] = useState('What should I do next?');
  const [draft, setDraft] = useState('');
  const [consent, setConsent] = useState(false);
  const custom = question === 'custom';
  const pending = useRef<string | null>(null);
  const locked = useRef(false);
  const [loading, setLoading] = useState(false);
  const [answer, setAnswer] = useState('');
  const [error, setError] = useState('');

  async function ask() {
    if (locked.current) return;
    locked.current = true;
    setLoading(true);
    setAnswer('');
    setError('');
    try {
      pending.current ??= crypto.randomUUID();
      const res = await fetch('/api/seeker/turn', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        signal: AbortSignal.timeout(20000),
        body: JSON.stringify({
          message: custom ? draft.trim() : question,
          aiConsent: custom && consent,
          approvedProvider: custom ? provider : undefined,
          idempotency_key: pending.current,
        }),
      });
      if (!res.ok) {
        if ([401, 403].includes(res.status)) {
          pending.current = null;
          setError('Refresh your records to confirm sign-in and care permissions.');
          return;
        }
        throw new Error();
      }
      const result = await res.json();
      if (typeof result?.response !== 'string' || !result.response.trim()) throw new Error();
      setAnswer(result.response);
      pending.current = null;
    } catch {
      setError('Your answer could not be loaded. Retry to check the same request.');
    } finally {
      locked.current = false;
      setLoading(false);
    }
  }

  return (
    <section className="mt-5 rounded-2xl border border-teal-100 bg-teal-50 p-5">
      <h2 className="font-semibold">Ask about my records</h2>
      <select
        aria-label="Question about my records"
        className="my-2 w-full rounded-xl border bg-white p-3"
        disabled={loading}
        value={question}
        onChange={(e) => {
          setQuestion(e.target.value);
          setConsent(false);
          setDraft('');
          setAnswer('');
          setError('');
          pending.current = null;
        }}
      >
        <option>What should I do next?</option>
        <option>What did my report say about HbA1c?</option>
        {provider && <option value="custom">Ask in my own words</option>}
      </select>
      {custom && (
        <div className="space-y-2 text-sm">
          <textarea
            className="w-full rounded-xl border bg-white p-3"
            aria-label="Your question"
            maxLength={400}
            disabled={loading}
            placeholder="What follow-ups are waiting for me?"
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              setConsent(false);
              pending.current = null;
              setError('');
              setAnswer('');
            }}
          />
          <p>
            Leave out names, contact details and medical history. For urgent concerns, seek human
            help.
          </p>
          <label>
            <input
              type="checkbox"
              disabled={loading}
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
            />{' '}
            I agree to send this question to {provider} to identify the topic. My records stay in
            WhatsMedi.
          </label>
        </div>
      )}
      <p className="mt-1 text-sm text-slate-700">
        Answers use your follow-ups or your latest verified, linked HbA1c result. This saves the
        question and answer to your signed-in conversation.
      </p>
      <button
        type="button"
        disabled={loading || (custom && (!consent || !draft.trim()))}
        onClick={() => void ask()}
        className="mt-3 min-h-11 rounded-xl bg-teal-800 px-4 font-semibold text-white disabled:opacity-60"
      >
        {loading ? 'Checking…' : error ? 'Retry' : answer ? 'Refresh answer' : 'Show answer'}
      </button>
      <p role="status" className="mt-2 text-sm">
        {error || answer}
      </p>
    </section>
  );
}
