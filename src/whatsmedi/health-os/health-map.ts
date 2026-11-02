export type HealthMapFreshness = 'CURRENT' | 'STALE' | 'UNKNOWN'

export type AuthorizedHealthEvent = Readonly<{
  id: string
  subjectId: string
  eventType: string
  occurredAt: string
  recordedAt: string
  dedupeKey: string
  provenance: string
  consentReference: string
  consentActive: boolean
  revokedAt?: string | null
  supersedesId?: string | null
  summary: string
}>

export type HealthMapEntry = Readonly<{
  eventId: string
  subjectId: string
  eventType: string
  summary: string
  provenance: string
  consentReference: string
  occurredAt: string
  freshness: HealthMapFreshness
}>

const FRESHNESS_WINDOW_MS = 72 * 60 * 60 * 1000

function freshness(recordedAt: string, now: number): HealthMapFreshness {
  const timestamp = Date.parse(recordedAt)
  if (!Number.isFinite(timestamp)) return 'UNKNOWN'
  return now - timestamp <= FRESHNESS_WINDOW_MS ? 'CURRENT' : 'STALE'
}

/**
 * Derives a read-only HealthMap projection from already-authorized events.
 * There is intentionally no manual HealthMap form and no persistence here;
 * callers persist the source event through the existing Health OS contracts.
 */
export function deriveHealthMap(events: readonly AuthorizedHealthEvent[], now = Date.now()): readonly HealthMapEntry[] {
  const active = events.filter((event) =>
    event.consentActive &&
    !event.revokedAt &&
    event.provenance.trim().length > 0 &&
    event.consentReference.trim().length > 0,
  )
  const superseded = new Set(active.map((event) => event.supersedesId).filter((id): id is string => Boolean(id)))
  const byDedupe = new Map<string, AuthorizedHealthEvent>()
  for (const event of active) {
    if (superseded.has(event.id)) continue
    const previous = byDedupe.get(event.dedupeKey)
    if (!previous || Date.parse(event.recordedAt) > Date.parse(previous.recordedAt)) byDedupe.set(event.dedupeKey, event)
  }
  return [...byDedupe.values()]
    .sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt))
    .map((event) => ({
      eventId: event.id,
      subjectId: event.subjectId,
      eventType: event.eventType,
      summary: event.summary,
      provenance: event.provenance,
      consentReference: event.consentReference,
      occurredAt: event.occurredAt,
      freshness: freshness(event.recordedAt, now),
    }))
}
