export type ContinuityState = 'now' | 'next' | 'later'
export type ContinuitySource = 'HEALTH_OS' | 'SERVICE_REQUEST' | 'TRANSACTION' | 'PROVIDER_DECISION' | 'REPORT' | 'FOLLOW_UP' | 'OUTCOME' | 'CARECIRCLE' | 'USER_INPUT' | 'AI_INFERENCE'

export type ContinuityItem = {
  id: string
  kind: string
  title: string
  summary?: string
  state: ContinuityState
  sourceType: ContinuitySource
  sourceId?: string
  recordedAt: string
  dueAt?: string | null
  actionable: boolean
  actionType?: string | null
  providerId?: string | null
  journeyId?: string | null
  provenance: string
}

export type ContinuityInput = Omit<ContinuityItem, 'state'> & { priority: number; bucket?: ContinuityState }

export type SeekerContinuitySnapshot = {
  personId: string
  generatedAt: string
  now: ContinuityItem[]
  next: ContinuityItem[]
  later: ContinuityItem[]
  provenance: Array<{ sourceType: ContinuitySource; sourceId?: string; provenance: string }>
}

export function deriveSeekerContinuity(personId: string, inputs: readonly ContinuityInput[], generatedAt = new Date().toISOString()): SeekerContinuitySnapshot {
  const ordered = inputs.filter((item) => item.provenance.trim().length > 0)
    .sort((a, b) => b.priority - a.priority || a.recordedAt.localeCompare(b.recordedAt) || a.id.localeCompare(b.id))
  const seen = new Set<string>()
  const items: ContinuityItem[] = []
  for (const { priority: _priority, bucket, ...item } of ordered) {
    const key = JSON.stringify([item.sourceType, item.kind, item.sourceId ?? item.id])
    if (seen.has(key)) continue
    seen.add(key)
    items.push({ ...item, state: bucket ?? (item.actionable ? 'now' : 'later') })
  }
  const now = items.filter((item) => item.state === 'now')
  const next = items.filter((item) => item.state === 'next')
  const later = items.filter((item) => item.state === 'later')
  return {
    personId,
    generatedAt,
    now,
    next,
    later,
    provenance: items.map((item) => ({ sourceType: item.sourceType, sourceId: item.sourceId, provenance: item.provenance })),
  }
}
