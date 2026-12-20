import type { ProviderInboxItem } from '@/whatsmedi/provider-experience/provider-inbox'
import Link from 'next/link'

export function ProviderInboxSummary({ items, partial = false }: { items: ProviderInboxItem[]; partial?: boolean }) {
  if (items.length === 0 && !partial) return <p>No operational work is currently assigned.</p>
  return (
    <section aria-label="Unified provider inbox" className="space-y-3">
      {partial && <p role="status">Some work sources are unavailable. Available assigned work is shown below; this is not a complete workload.</p>}
      {items.map((item) => (
        <article key={item.itemId} className="rounded border p-4">
          <p className="text-sm font-medium">{item.sourceType} · {item.state}</p>
          <p className="text-sm">Next action: {item.nextAction ?? 'No action'}</p>
          <p className="text-xs">Responsible: {item.actionRequiredBy} · Priority {item.priority}</p>
          {item.dueAt ? <p className="text-xs">Due: {item.dueAt}</p> : null}
          <p className="text-xs">Source: {item.provenance} / {item.sourceId}</p>
          <Link className="text-sm underline" href={item.sourceType === 'APPOINTMENT' ? '#request-' + item.sourceId : '/provider/appointments'}>Open provider work</Link>
        </article>
      ))}
    </section>
  )
}
