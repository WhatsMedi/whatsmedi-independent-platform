import { describe, expect, it } from 'vitest'
import {
  deriveHealthMap,
  deriveHyperlocalCapacityAction,
  derivePrivacySafeHyperlocalMap,
  type AuthorizedHealthEvent,
  type HyperlocalMapSignal,
} from './health-map'

const event = (overrides: Partial<AuthorizedHealthEvent> = {}): AuthorizedHealthEvent => ({
  id: 'event-1', subjectId: 'synthetic-subject', eventType: 'report', occurredAt: '2026-11-02T10:00:00.000Z',
  recordedAt: '2026-11-02T10:00:00.000Z', dedupeKey: 'report:1', provenance: 'conversation:synthetic',
  consentReference: 'consent:synthetic', consentActive: true, revokedAt: null, supersedesId: null,
  summary: 'Synthetic report event', ...overrides,
})

describe('derived HealthMap projection', () => {
  it('derives from authorized events with provenance, consent and freshness', () => {
    expect(deriveHealthMap([event()], Date.parse('2026-11-02T12:00:00.000Z'))).toMatchObject([{
      eventId: 'event-1', provenance: 'conversation:synthetic', consentReference: 'consent:synthetic', freshness: 'CURRENT',
    }])
  })

  it('deduplicates, applies corrections and excludes revoked or incomplete events', () => {
    const corrected = event({ id: 'event-2', recordedAt: '2026-11-02T11:00:00.000Z', supersedesId: 'event-1', summary: 'Corrected synthetic report' })
    const duplicate = event({ id: 'event-3', recordedAt: '2026-11-02T09:00:00.000Z' })
    const revoked = event({ id: 'event-4', dedupeKey: 'revoked', revokedAt: '2026-11-02T11:00:00.000Z' })
    const missingConsent = event({ id: 'event-5', dedupeKey: 'missing-consent', consentActive: false })
    expect(deriveHealthMap([event(), corrected, duplicate, revoked, missingConsent])).toEqual([
      expect.objectContaining({ eventId: 'event-2', summary: 'Corrected synthetic report' }),
    ])
  })

  it('marks invalid timestamps as unknown and old records as stale', () => {
    expect(deriveHealthMap([event({ id: 'old', recordedAt: '2026-10-01T00:00:00.000Z' })], Date.parse('2026-11-02T00:00:00.000Z'))[0]?.freshness).toBe('STALE')
    expect(deriveHealthMap([event({ id: 'unknown', recordedAt: 'not-a-date' })])[0]?.freshness).toBe('UNKNOWN')
  })
})

const signal = (overrides: Partial<HyperlocalMapSignal> = {}): HyperlocalMapSignal => ({
  id: 'signal-1',
  accountId: 'synthetic-account',
  kind: 'demand',
  serviceCategory: 'DIAGNOSTICS',
  geographicBucket: {
    country: 'IN',
    region: 'UP',
    city: 'GREATER_NOIDA',
    locality: 'GREATER_NOIDA_WEST',
    cell: 'cell-001',
  },
  occurredAt: '2026-11-05T10:00:00.000Z',
  recordedAt: '2026-11-05T10:00:00.000Z',
  dedupeKey: 'demand-1',
  provenance: 'synthetic-authorized-request',
  consentReference: 'consent-synthetic-v1',
  consentActive: true,
  verified: true,
  revokedAt: null,
  ...overrides,
})

describe('privacy-safe hyperlocal HealthMap projection', () => {
  it('suppresses small cohorts and never produces an operational action from them', () => {
    const projection = derivePrivacySafeHyperlocalMap([signal()], Date.parse('2026-11-05T11:00:00.000Z'))
    expect(projection).toMatchObject([{
      suppressed: true,
      suppressionReason: 'below_minimum_cohort',
      action: 'NO_SAFE_ACTION',
      demand: 1,
    }])
    expect(JSON.stringify(projection)).not.toContain('synthetic-account')
  })

  it('derives a fresh demand gap only from consented, verified, privacy-safe signals', () => {
    const inputs = [
      signal({ id: 'd1', dedupeKey: 'd1' }),
      signal({ id: 'd2', dedupeKey: 'd2' }),
      signal({ id: 'd3', dedupeKey: 'd3' }),
      signal({ id: 's1', kind: 'verified_supply', dedupeKey: 's1', quantity: 1 }),
      signal({ id: 'c1', kind: 'completed', dedupeKey: 'c1', quantity: 1 }),
      signal({ id: 'revoked', dedupeKey: 'revoked', revokedAt: '2026-11-05T10:30:00.000Z' }),
      signal({ id: 'unverified', dedupeKey: 'unverified', verified: false }),
    ]
    const projection = derivePrivacySafeHyperlocalMap(inputs, Date.parse('2026-11-05T11:00:00.000Z'))
    expect(projection).toMatchObject([{
      demand: 3,
      verifiedSupply: 1,
      completed: 1,
      gap: 2,
      suppressed: false,
      freshness: 'CURRENT',
      action: 'REQUEST_UPDATED_AVAILABILITY',
      provenance: ['synthetic-authorized-request'],
    }])
  })

  it('keeps tenants and stale/unknown signals isolated and fail-closed', () => {
    const stale = signal({ accountId: 'account-a', recordedAt: '2026-10-01T00:00:00.000Z', dedupeKey: 'stale' })
    const foreign = signal({ accountId: 'account-b', dedupeKey: 'foreign' })
    const unknown = signal({ accountId: 'account-c', recordedAt: 'not-a-date', dedupeKey: 'unknown' })
    const projections = derivePrivacySafeHyperlocalMap([stale, foreign, unknown], Date.parse('2026-11-05T11:00:00.000Z'))
    expect(projections).toHaveLength(3)
    expect(projections.every((entry) => entry.action === 'NO_SAFE_ACTION')).toBe(true)
    expect(projections.every((entry) => entry.suppressed)).toBe(true)
  })

  it('rejects an unsafe minimum cohort threshold', () => {
    expect(() => derivePrivacySafeHyperlocalMap([], Date.now(), 1)).toThrow('at least 2')
  })

  it('derives a provider-approved service-radius opportunity without patient data', () => {
    const action = deriveHyperlocalCapacityAction({
      qualifiedDemand: 3, matchableDemand: 0, eligibleSupply: 1,
      blockedByCapacity: 0, blockedByServiceability: 2, blockedByAvailability: 0,
      freshness: 'CURRENT', privacyThresholdMet: true,
    }, { now: Date.parse('2026-11-05T11:00:00.000Z'), expiresAt: '2026-11-05T12:00:00.000Z', providerTenantId: 'lab-a', currentRadiusKm: 4 })
    expect(action).toMatchObject({ action: 'REQUEST_SERVICE_RADIUS_EXTENSION', requiresProviderApproval: true, providerTenantId: 'lab-a' })
    expect(action.proposedChange).toEqual({ field: 'service_radius_km', from: 4, to: 6 })
  })

  it('fails closed for stale, below-threshold, or providerless gaps', () => {
    expect(deriveHyperlocalCapacityAction({ qualifiedDemand: 4, matchableDemand: 1, eligibleSupply: 0, blockedByCapacity: 1, blockedByServiceability: 0, blockedByAvailability: 0, freshness: 'STALE', privacyThresholdMet: true }, { now: Date.now(), expiresAt: 'x' }).action).toBe('NO_PERMITTED_PROVIDER_ACTION')
    expect(deriveHyperlocalCapacityAction({ qualifiedDemand: 4, matchableDemand: 1, eligibleSupply: 0, blockedByCapacity: 1, blockedByServiceability: 0, blockedByAvailability: 0, freshness: 'CURRENT', privacyThresholdMet: true }, { now: Date.now(), expiresAt: 'x' }).action).toBe('PROVIDER_RECRUITMENT_REQUIRED')
  })
})
