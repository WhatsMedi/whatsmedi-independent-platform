/** Pure diagnostics assurance projection. Caller must supply authorised, tenant-scoped evidence. No I/O, external model calls, or operational authority. */

const milestones = [
  'care_request_created', 'care_request_accepted', 'care_request_completed',
  'care_request_cancelled', 'care_request_rejected',
] as const

type Milestone = typeof milestones[number]
type BookingEvent = Readonly<{
  requestId: string
  tenantId: string
  at: string
  event: Milestone
}>

/** Only an authorized adapter may mark events as verified diagnostics evidence. */
export interface DiagnosticsEvidence {
  readonly tenantId: string
  readonly events: readonly BookingEvent[]
  readonly coverage: Readonly<{
    kind: 'synthetic' | 'verified'
    windowStart: string
    through: string
    includesOpenBacklog: boolean
  }> | null
}

interface BriefInput {
  readonly tenantId: string
  readonly start: string
  readonly end: string
  readonly responseMinutes: number
  readonly upgradeThreshold: number
}

const owner = 'Provider Operations'
type GapStatus = 'open' | 'recovered' | 'closed_without_recovery'

interface GapCase {
  readonly requestRef: string
  readonly reason: 'provider_response_overdue'
  readonly owner: typeof owner
  readonly overdueAt: string
  readonly status: GapStatus
  readonly nextAction: string
  readonly resolution: Readonly<{ event: Milestone; at: string }> | null
}

interface DeliveryCounts {
  readonly started: number
  readonly confirmed: number
  readonly fulfilled: number
  readonly newlyStalled: number
  readonly recovered: number
  readonly open: number
}

export function projectServiceAssurance(input: BriefInput, evidence: DiagnosticsEvidence) {
  const { tenantId, start, end, responseMinutes, upgradeThreshold } = input
  const startMs = timestamp(start)
  const endMs = timestamp(end)
  if (!tenantId || endMs <= startMs || !Number.isSafeInteger(responseMinutes) || responseMinutes < 1 ||
      responseMinutes > 24 * 60 || !Number.isSafeInteger(upgradeThreshold) || upgradeThreshold < 1) {
    throw new Error('Invalid service assurance window or thresholds')
  }
  if (evidence.tenantId !== tenantId || evidence.events.some(event => event.tenantId !== tenantId)) {
    throw new Error('Service assurance evidence must be scoped to one tenant')
  }

  const coverage = evidence.coverage
  let evidenceGap: string | null = null
  if (!coverage || (coverage.kind !== 'synthetic' && coverage.kind !== 'verified') || timestamp(coverage.windowStart) > startMs || timestamp(coverage.through) < endMs ||
      !coverage.includesOpenBacklog) {
    evidenceGap = 'Provide diagnostics booking history through the report cutoff, including open backlog.'
  }

  const requests = new Map<string, Map<Milestone, number>>()
  for (const event of evidence.events) {
    const at = timestamp(event.at)
    if (at > endMs || !milestones.includes(event.event)) continue
    if (!/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(event.requestId)) {
      throw new Error('Invalid diagnostics request reference')
    }
    const history = requests.get(event.requestId) ?? new Map<Milestone, number>()
    const previous = history.get(event.event)
    if (previous !== undefined && previous !== at) {
      evidenceGap = 'Reconcile conflicting milestone timestamps in the diagnostics feed.'
    }
    history.set(event.event, Math.min(at, previous ?? at))
    requests.set(event.requestId, history)
  }

  const gaps: GapCase[] = []
  const counts = { started: 0, confirmed: 0, fulfilled: 0, newlyStalled: 0, recovered: 0, open: 0 }
  const withinWindow = (at: number | undefined) => at !== undefined && at > startMs && at <= endMs
  for (const [requestRef, history] of requests) {
    const started = history.get('care_request_created')
    const accepted = history.get('care_request_accepted')
    const completed = history.get('care_request_completed')
    const cancelled = history.get('care_request_cancelled')
    const rejected = history.get('care_request_rejected')
    const ended = cancelled ?? rejected
    if (started === undefined || (accepted !== undefined && accepted < started) ||
        (ended !== undefined && ended < started) ||
        (cancelled !== undefined && rejected !== undefined) ||
        (accepted !== undefined && rejected !== undefined) ||
        (completed !== undefined && ended !== undefined) ||
        (accepted !== undefined && ended !== undefined && ended <= accepted) ||
        (completed !== undefined && (accepted === undefined || completed < accepted ||
          (ended !== undefined && ended <= completed)))) {
      evidenceGap = 'Reconcile diagnostics booking milestones before using the report.'
      continue
    }

    if (withinWindow(started)) counts.started++
    if (withinWindow(accepted)) counts.confirmed++
    if (withinWindow(completed)) counts.fulfilled++

    const overdue = started + responseMinutes * 60_000
    const resolvedAt = accepted ?? ended
    if (overdue > endMs || (resolvedAt !== undefined && resolvedAt <= overdue)) continue

    let status: GapStatus = 'open'
    let nextAction = 'Verify provider response and assign a time for the next seeker update.'
    let resolution: GapCase['resolution'] = null
    if (accepted !== undefined) {
      status = 'recovered'
      nextAction = 'Continue tracking fulfilment evidence.'
      resolution = { event: 'care_request_accepted', at: iso(accepted) }
      if (withinWindow(accepted)) counts.recovered++
    } else if (ended !== undefined) {
      status = 'closed_without_recovery'
      nextAction = 'Review alternate options if the seeker requests help.'
      resolution = { event: cancelled !== undefined ? 'care_request_cancelled' : 'care_request_rejected', at: iso(ended) }
    } else {
      counts.open++
    }
    if (withinWindow(overdue)) counts.newlyStalled++
    // Keep unresolved backlog plus cases with activity in the report window.
    if (status === 'open' || withinWindow(overdue) || withinWindow(resolvedAt)) {
      gaps.push({ requestRef, reason: 'provider_response_overdue', owner, overdueAt: iso(overdue), status, nextAction, resolution })
    }
  }
  gaps.sort((a, b) => a.overdueAt.localeCompare(b.overdueAt) || a.requestRef.localeCompare(b.requestRef))

  const delivery: DeliveryCounts | null = evidenceGap ? null : counts
  const upgrade = delivery && delivery.newlyStalled >= upgradeThreshold
    ? {
      state: 'proposed' as const,
      owner,
      affectedRequests: delivery.newlyStalled,
      issue: 'Investigate repeated missed provider response deadlines.',
      acceptance: 'Replay overdue bookings, verify follow-up routing and compare missed-response counts over matching cohorts.',
    }
    : null
  return {
    window: { start, end },
    evidenceStatus: evidenceGap ? 'UNVERIFIED' as const : coverage?.kind === 'synthetic' ? 'SYNTHETIC' as const : 'VERIFIED' as const,
    evidenceGap,
    delivery,
    gaps: evidenceGap ? [] : gaps,
    upgrade,
    decision: evidenceGap ? 'Restore or reconcile the diagnostics evidence feed.'
      : counts.open ? 'Assign Provider Operations to review the oldest overdue booking.'
      : upgrade ? 'Assign an owner to investigate the recurring response gap.'
      : 'No CEO decision surfaced in the monitored booking workflow.',
  }
}

function timestamp(value: string): number {
  const milliseconds = Date.parse(value)
  if (!Number.isFinite(milliseconds) || iso(milliseconds) !== value) {
    throw new Error('Expected a canonical UTC timestamp')
  }
  return milliseconds
}

function iso(milliseconds: number): string {
  return new Date(milliseconds).toISOString()
}
