import { describe, expect, it } from 'vitest'
import { deriveHealthMap, type AuthorizedHealthEvent } from './health-map'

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
