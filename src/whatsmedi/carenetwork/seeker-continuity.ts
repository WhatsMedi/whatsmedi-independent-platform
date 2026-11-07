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

const priority = (item: ContinuityInput) => item.priority

export function deriveSeekerContinuity(personId: string, inputs: readonly ContinuityInput[], generatedAt = new Date().toISOString()): SeekerContinuitySnapshot {
  const items = Array.from(new Map(inputs
    .filter((item) => item.provenance.trim().length > 0)
    .map(({ priority: _priority, bucket, ...item }) => ({ ...item, state: bucket ?? (item.actionable ? 'now' : 'later') } as ContinuityItem))
    .map((item) => [`${item.kind}:${item.sourceId ?? item.id}`, item] as const)).values())
    .sort((a, b) => (priority(inputs.find((input) => input.id === b.id)!) - priority(inputs.find((input) => input.id === a.id)!)) || a.recordedAt.localeCompare(b.recordedAt))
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
