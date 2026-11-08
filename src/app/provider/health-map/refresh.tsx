'use client';
import { useEffect, useTransition } from 'react';
import { useRouter } from 'next/navigation';

export function HealthMapRefresh() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const refresh = () => startTransition(() => router.refresh());
  useEffect(() => {
    const timer = setInterval(() => { if (document.visibilityState === 'visible') startTransition(() => router.refresh()); }, 60000);
    return () => clearInterval(timer);
  }, [router]);
  return <button onClick={refresh} disabled={pending} className="rounded-lg bg-teal-800 px-5 py-3 text-white disabled:opacity-60">{pending ? 'Refreshing…' : 'Refresh HealthMap'}</button>;
}
