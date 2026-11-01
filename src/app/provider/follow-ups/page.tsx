import Link from "next/link"

export default function Page() {
  return (
    <main className="min-h-screen bg-slate-50 px-6 py-10 text-slate-950">
      <div className="mx-auto max-w-4xl">
        <Link href="/provider" className="text-sm font-medium text-emerald-700">
          ← Provider Portal
        </Link>

        <div className="mt-8 rounded-xl border border-slate-200 bg-white p-8 shadow-sm">
          <p className="text-sm font-medium text-emerald-700">WHATSMEDI</p>
          <h1 className="mt-2 text-3xl font-semibold">Follow-ups</h1>
          <p className="mt-3 text-slate-600">Follow-up workspace. Care and communication actions will be connected here.</p>
          <div className="mt-8 rounded-lg bg-slate-50 p-5 text-sm text-slate-600">
            This workspace is now part of the Provider Portal route structure.
            Business actions will be connected against the existing WhatsMedi
            and WhatsMedi contracts in the next implementation slices.
          </div>
        </div>
      </div>
    </main>
  )
}
