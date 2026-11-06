'use client';
import { useState } from 'react';
import Link from 'next/link';
export default function HandoffPage() {
  const [message, setMessage] = useState(
    'Sign in, then open your requested workspace.'
  );
  function preserve() {
    const token = window.location.hash.slice(1);
    if (token) sessionStorage.setItem('whatsmedi-handoff', token);
  }
  async function consume() {
    try {
      const token =
        window.location.hash.slice(1) ||
        sessionStorage.getItem('whatsmedi-handoff');
      const response = await fetch('/api/provider/experience', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'handoff_use', token }),
      });
      const result = await response.json();
      if (response.ok) {
        sessionStorage.removeItem('whatsmedi-handoff');
        window.history.replaceState(null, '', '/provider/handoff');
        const destination = typeof result.data?.destination === 'string' ? result.data.destination : '';
        // Handoffs are always same-origin WhatsMedi paths. Never allow a
        // server/configuration regression or attacker-controlled value to
        // send a provider to a legacy external origin.
        if (!destination.startsWith('/') || destination.startsWith('//') || /wacrm|railway\.app/i.test(destination)) {
          setMessage('This secure workspace handoff is unavailable. Please sign in again.');
          return;
        }
        window.location.assign(destination);
      } else setMessage(result.error?.message ?? 'Handoff unavailable');
    } catch {
      setMessage('Unable to open this handoff. Please try again.');
    }
  }
  return (
    <main className="mx-auto max-w-lg space-y-5 p-8">
      <h1 className="text-2xl font-semibold">Open WhatsMedi One</h1>
      <p role="status">{message}</p>
      <Link href="/login?next=/provider/handoff" onClick={preserve}>
        Sign in
      </Link>
      <button
        className="block rounded bg-teal-700 p-3 text-white"
        onClick={consume}
      >
        Open secure workspace
      </button>
    </main>
  );
}
