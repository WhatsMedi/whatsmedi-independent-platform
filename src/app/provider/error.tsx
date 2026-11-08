'use client';

import Link from 'next/link';

export default function ProviderError({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <main className="mx-auto max-w-3xl space-y-5 p-8">
      <h1 className="text-2xl font-semibold">Provider workspace could not load</h1>
      <p role="alert">We could not retrieve your current workspace. This does not mean your membership or saved work has been removed.</p>
      <p>If an action was interrupted, refresh its status before submitting it again.</p>
      <button className="rounded-lg bg-teal-800 px-5 py-3 text-white" onClick={() => retry()}>Try again</button>
      <Link className="ml-4 underline" href="/help">Get help</Link>
    </main>
  );
}
