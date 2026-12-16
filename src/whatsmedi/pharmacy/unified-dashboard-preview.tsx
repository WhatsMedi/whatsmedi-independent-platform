import type { DashboardModel } from './unified-dashboard-model';

/**
 * Isolated presentation component for review. It has no data fetching,
 * navigation links, mutation controls, or authority of its own.
 * All capabilities remain explicitly unavailable until server integration.
 */
export function UnifiedDashboardPreview({ model }: { model: DashboardModel }) {
  if (model.state !== 'preview') return (
    <section aria-label="Workspace status" className="rounded-xl border border-slate-200 bg-white p-6 text-slate-900">
      <h1 className="text-xl font-semibold">Workspace unavailable</h1>
      <p className="mt-2 text-sm text-slate-600">Sign in and select an authorised workspace to continue.</p>
    </section>
  );
  return (
    <section aria-label="WhatsMedi workspace preview" className="mx-auto max-w-5xl space-y-5 p-4 text-slate-900 sm:p-6">
      <header className="rounded-xl border border-slate-200 bg-white p-5">
        <p className="text-sm font-semibold text-blue-800">WhatsMedi™</p>
        <h1 className="mt-2 text-2xl font-semibold">{model.title}</h1>
        <p className="mt-2 text-sm text-slate-600" role="status">Development preview — services are not connected.</p>
      </header>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {model.tiles.map(tile => (
          <article key={tile.id} className="rounded-xl border border-slate-200 bg-white p-4">
            <h2 className="text-base font-semibold">{tile.label}</h2>
            <p className="mt-2 text-sm text-slate-600">Not connected</p>
          </article>
        ))}
      </div>
      {model.tiles.length === 0 && <p className="text-sm text-slate-600">No operational capabilities are configured for this workspace in the current MVP.</p>}
    </section>
  );
}
