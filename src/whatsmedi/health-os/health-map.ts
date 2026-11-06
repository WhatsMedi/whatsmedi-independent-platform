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

export type HyperlocalMapSignalKind = 'demand' | 'verified_supply' | 'completed'

export type HyperlocalMapSignal = Readonly<{
  id: string
  accountId: string
  kind: HyperlocalMapSignalKind
  serviceCategory: string
  geographicBucket: Readonly<{
    country: string
    region: string
    city: string
    locality: string
    /** Privacy-safe aggregate cell; never a raw address or precise coordinate. */
    cell: string
  }>
  occurredAt: string
  recordedAt: string
  dedupeKey: string
  provenance: string
  consentReference: string
  consentActive: boolean
  verified: boolean
  revokedAt?: string | null
  quantity?: number
}>

export type HyperlocalMapProjection = Readonly<{
  bucketKey: string
  serviceCategory: string
  geography: HyperlocalMapSignal['geographicBucket']
  demand: number
  verifiedSupply: number
  completed: number
  gap: number
  freshness: HealthMapFreshness
  suppressed: boolean
  suppressionReason?: 'below_minimum_cohort' | 'stale_or_unknown' | 'no_authorized_signal'
  action: 'NO_SAFE_ACTION' | 'REQUEST_UPDATED_AVAILABILITY' | 'RECRUIT_PROVIDER_CATEGORY'
  provenance: readonly string[]
}>

export type HyperlocalCapacityState = Readonly<{
  qualifiedDemand: number
  matchableDemand: number
  eligibleSupply: number
  blockedByCapacity: number
  blockedByServiceability: number
  blockedByAvailability: number
  freshness: HealthMapFreshness
  privacyThresholdMet: boolean
}>

export type HyperlocalCapacityAction = Readonly<{
  action: 'REQUEST_PROVIDER_CAPACITY_INCREASE' | 'REQUEST_SERVICE_RADIUS_EXTENSION' | 'REQUEST_AVAILABILITY_REFRESH' | 'PROVIDER_RECRUITMENT_REQUIRED' | 'NO_PERMITTED_PROVIDER_ACTION'
  reasonCode: string
  requiresProviderApproval: boolean
  expiresAt: string
  providerTenantId?: string
  proposedChange?: Readonly<{ field: 'capacity' | 'service_radius_km' | 'availability'; from: number; to: number }>
}>

export function deriveHyperlocalCapacityAction(
  state: HyperlocalCapacityState,
  options: Readonly<{ now: number; expiresAt: string; providerTenantId?: string; currentRadiusKm?: number }>,
): HyperlocalCapacityAction {
  if (!state.privacyThresholdMet || state.freshness !== 'CURRENT' || state.qualifiedDemand <= state.matchableDemand) {
    return { action: 'NO_PERMITTED_PROVIDER_ACTION', reasonCode: 'NO_CURRENT_PRIVACY_SAFE_GAP', requiresProviderApproval: true, expiresAt: options.expiresAt }
  }
  if (!options.providerTenantId) {
    return { action: 'PROVIDER_RECRUITMENT_REQUIRED', reasonCode: 'NO_ELIGIBLE_PROVIDER_ACTION', requiresProviderApproval: true, expiresAt: options.expiresAt }
  }
  if (state.blockedByServiceability > 0 && Number.isFinite(options.currentRadiusKm)) {
    const from = options.currentRadiusKm!
    return { action: 'REQUEST_SERVICE_RADIUS_EXTENSION', reasonCode: 'SERVICEABILITY_BLOCKED', requiresProviderApproval: true, expiresAt: options.expiresAt, providerTenantId: options.providerTenantId, proposedChange: { field: 'service_radius_km', from, to: from + 2 } }
  }
  if (state.blockedByCapacity > 0) {
    return { action: 'REQUEST_PROVIDER_CAPACITY_INCREASE', reasonCode: 'CAPACITY_BLOCKED', requiresProviderApproval: true, expiresAt: options.expiresAt, providerTenantId: options.providerTenantId }
  }
  return { action: 'REQUEST_AVAILABILITY_REFRESH', reasonCode: 'AVAILABILITY_BLOCKED', requiresProviderApproval: true, expiresAt: options.expiresAt, providerTenantId: options.providerTenantId }
}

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

const DEFAULT_MINIMUM_COHORT = 3

function signalQuantity(signal: HyperlocalMapSignal) {
  return Number.isSafeInteger(signal.quantity) && signal.quantity! > 0 ? signal.quantity! : 1
}

/**
 * Derives privacy-safe hyperlocal projections from already-authorized,
 * server-recorded signals. It never accepts raw location, conversation text,
 * subject identifiers, or manual map edits, and suppresses small cohorts.
 */
export function derivePrivacySafeHyperlocalMap(
  signals: readonly HyperlocalMapSignal[],
  now = Date.now(),
  minimumCohort = DEFAULT_MINIMUM_COHORT,
): readonly HyperlocalMapProjection[] {
  if (!Number.isSafeInteger(minimumCohort) || minimumCohort < 2) {
    throw new TypeError('Minimum cohort must be an integer of at least 2')
  }
  const active = signals.filter((signal) =>
    signal.accountId.trim().length > 0 &&
    signal.serviceCategory.trim().length > 0 &&
    signal.geographicBucket.country.trim().length > 0 &&
    signal.geographicBucket.region.trim().length > 0 &&
    signal.geographicBucket.city.trim().length > 0 &&
    signal.geographicBucket.locality.trim().length > 0 &&
    signal.geographicBucket.cell.trim().length > 0 &&
    signal.provenance.trim().length > 0 &&
    signal.consentReference.trim().length > 0 &&
    signal.consentActive &&
    !signal.revokedAt &&
    signal.verified,
  )
  const latest = new Map<string, HyperlocalMapSignal>()
  for (const signal of active) {
    const key = `${signal.accountId}:${signal.dedupeKey}`
    const previous = latest.get(key)
    if (!previous || Date.parse(signal.recordedAt) > Date.parse(previous.recordedAt)) {
      latest.set(key, signal)
    }
  }
  const grouped = new Map<string, {
    geography: HyperlocalMapSignal['geographicBucket']
    serviceCategory: string
    demand: number
    verifiedSupply: number
    completed: number
    freshness: HealthMapFreshness
    provenance: Set<string>
    signalCount: number
  }>()
  for (const signal of latest.values()) {
    const recorded = Date.parse(signal.recordedAt)
    const freshnessState = freshness(signal.recordedAt, now)
    const key = `${signal.accountId}:${signal.serviceCategory}:${signal.geographicBucket.cell}`
    const current = grouped.get(key) ?? {
      geography: signal.geographicBucket,
      serviceCategory: signal.serviceCategory,
      demand: 0,
      verifiedSupply: 0,
      completed: 0,
      freshness: freshnessState,
      provenance: new Set<string>(),
      signalCount: 0,
    }
    current.signalCount += signalQuantity(signal)
    current.provenance.add(signal.provenance)
    current.demand += signal.kind === 'demand' ? signalQuantity(signal) : 0
    current.verifiedSupply += signal.kind === 'verified_supply' ? signalQuantity(signal) : 0
    current.completed += signal.kind === 'completed' ? signalQuantity(signal) : 0
    if (freshnessState === 'UNKNOWN' || (freshnessState === 'STALE' && current.freshness === 'CURRENT')) {
      current.freshness = freshnessState
    }
    if (!Number.isFinite(recorded)) current.freshness = 'UNKNOWN'
    grouped.set(key, current)
  }
  return [...grouped.values()].map((entry) => {
    const suppressed = entry.signalCount < minimumCohort
    const stale = entry.freshness !== 'CURRENT'
    const gap = Math.max(0, entry.demand - entry.verifiedSupply)
    const action = suppressed || stale || gap === 0
      ? 'NO_SAFE_ACTION'
      : entry.verifiedSupply === 0
        ? 'RECRUIT_PROVIDER_CATEGORY'
        : 'REQUEST_UPDATED_AVAILABILITY'
    const suppressionReason = suppressed
      ? 'below_minimum_cohort'
      : stale
        ? 'stale_or_unknown'
        : undefined
    return Object.freeze({
      bucketKey: `${entry.geography.country}/${entry.geography.region}/${entry.geography.city}/${entry.geography.locality}/${entry.geography.cell}`,
      serviceCategory: entry.serviceCategory,
      geography: Object.freeze({ ...entry.geography }),
      demand: entry.demand,
      verifiedSupply: entry.verifiedSupply,
      completed: entry.completed,
      gap,
      freshness: entry.freshness,
      suppressed,
      ...(suppressionReason ? { suppressionReason } : {}),
      action,
      provenance: Object.freeze([...entry.provenance].sort()),
    })
  }).sort((left, right) => left.bucketKey.localeCompare(right.bucketKey) || left.serviceCategory.localeCompare(right.serviceCategory))
}
