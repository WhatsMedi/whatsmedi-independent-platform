import { describe, expect, it } from 'vitest'
import { assessHomecareReplacementEvidence, type HomecareReplacementEvent } from './homecare-replacement-evidence'

const kinds = ['no_show', 'replacement_assigned', 'check_in', 'attended', 'completed'] as const
const events: HomecareReplacementEvent[] = kinds.map((kind, i) => ({
  tenantId: 'synthetic-tenant', requestId: 'request-1', branchId: 'main',
  professionalId: i === 0 ? 'original' : 'replacement',
  eventId: String(i), at: new Date(Date.UTC(2026, 11, 16, 8, i)).toISOString(), kind,
}))
const input = {
  tenantId: 'synthetic-tenant', requestId: 'request-1', branchId: 'main',
  originalProfessionalId: 'original', replacementProfessionalId: 'replacement',
  through: '2026-12-16T09:00:00.000Z', evidence: 'synthetic' as const, events,
}

describe('historical homecare replacement evidence', () => {
  it('recognises a complete audit without granting live authority', () => {
    expect(assessHomecareReplacementEvidence(input)).toEqual({
      status: 'COMPLETE_EVIDENCE', reason: null, evidence: 'synthetic', observedStages: 5,
    })
  })
  it('does not report incomplete visits as complete', () => {
    expect(assessHomecareReplacementEvidence({ ...input, events: events.slice(0, 3) }).status).toBe('INCOMPLETE_EVIDENCE')
  })
  it('deduplicates exact replay and rejects conflicting replay', () => {
    expect(assessHomecareReplacementEvidence({ ...input, events: [...events, events[1]] }).observedStages).toBe(5)
    expect(assessHomecareReplacementEvidence({ ...input, events: [...events, { ...events[1], at: '2026-12-16T08:00:30.000Z' }] }).reason).toBe('conflicting_replay')
  })
  it.each(['tenantId', 'requestId', 'branchId'] as const)('rejects wrong %s', (field) => {
    expect(assessHomecareReplacementEvidence({ ...input, events: [{ ...events[0], [field]: 'other' }] }).reason).toBe('scope_mismatch')
  })
  it('rejects a substituted professional and missing no-show', () => {
    expect(assessHomecareReplacementEvidence({ ...input, events: [{ ...events[0], professionalId: 'replacement' }] }).reason).toBe('professional_mismatch')
    expect(assessHomecareReplacementEvidence({ ...input, events: events.slice(1) }).reason).toBe('invalid_sequence')
  })
  it('rejects future events and non-canonical timestamps', () => {
    expect(assessHomecareReplacementEvidence({ ...input, through: events[0].at }).reason).toBe('invalid_event')
    expect(assessHomecareReplacementEvidence({ ...input, events: [{ ...events[0], at: 'invalid' }] }).reason).toBe('invalid_event')
  })
  it('rejects replacing a worker with the same person', () => {
    expect(assessHomecareReplacementEvidence({ ...input, replacementProfessionalId: 'original' }).reason).toBe('invalid_scope')
  })
})
