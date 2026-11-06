import { describe, expect, it } from 'vitest'
import { buildActionClaimFromHealthcareIntent } from './hyperlocal-action-claim-adapter'

describe('Hyperlocal Gate 5 action claim adapter', () => {
  it('builds the canonical appointment.create claim with deterministic idempotency', () => {
    const claim = buildActionClaimFromHealthcareIntent({ accountId: 'tenant-a', intentId: 'intent-a', personId: 'person-a', contactId: 'contact-a', providerId: 'lab-a', appointmentType: 'HbA1c home collection', scheduledAt: '2026-11-05T12:00:00.000Z', correlationId: 'corr-a', eventId: 'event-a', rematchReason: 'SERVICEABLE_AFTER_COVERAGE_CHANGE' })
    expect(claim).toMatchObject({ actionId: 'appointment.create', actorId: 'person-a', userConfirmed: true, idempotencyKey: 'hyperlocal:intent-a:lab-a:event-a', input: { providerId: 'lab-a', intentId: 'intent-a', causationId: 'event-a' } })
  })
})
