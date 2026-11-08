'use client'

export default function Error({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="space-y-3 p-8">
      <p role="alert">Provider work is temporarily unavailable.</p>
      <button className="rounded border px-3 py-2" onClick={() => reset()}>Retry</button>
    </main>
  )
}
