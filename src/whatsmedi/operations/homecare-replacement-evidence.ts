/** Read-only acceptance projection for historical homecare replacement evidence.
 * Only a trusted server adapter may supply verified records. This function
 * never assigns staff, grants access, writes records or certifies a live visit.
 */
export type HomecareReplacementEvent = Readonly<{
  tenantId: string
  requestId: string
  branchId: string
  professionalId: string
  eventId: string
  at: string
  kind: 'no_show' | 'replacement_assigned' | 'check_in' | 'attended' | 'completed'
}>

type Input = Readonly<{
  tenantId: string
  requestId: string
  branchId: string
  originalProfessionalId: string
  replacementProfessionalId: string
  through: string
  evidence: 'synthetic' | 'verified'
  events: readonly HomecareReplacementEvent[]
}>

const sequence = ['no_show', 'replacement_assigned', 'check_in', 'attended', 'completed'] as const

function validTime(value: string) {
  const ms = Date.parse(value)
  return Number.isFinite(ms) && new Date(ms).toISOString() === value
}

/** A complete chronological, request-bound audit is required. This is not
 * eligibility, authorization, consent, or fulfilment authority.
 */
export function assessHomecareReplacementEvidence(input: Input) {
  const invalid = (reason: string) => ({ status: 'UNVERIFIED' as const, reason, observedStages: 0 })
  if (![input.tenantId, input.requestId, input.branchId, input.originalProfessionalId,
    input.replacementProfessionalId].every(value => typeof value === 'string' && value.trim().length > 0) ||
    input.originalProfessionalId === input.replacementProfessionalId ||
    !validTime(input.through) || !['synthetic', 'verified'].includes(input.evidence)) {
    return invalid('invalid_scope')
  }
  const unique = new Map<string, HomecareReplacementEvent>()
  for (const event of input.events) {
    if (event.tenantId !== input.tenantId || event.requestId !== input.requestId || event.branchId !== input.branchId) {
      return invalid('scope_mismatch')
    }
    if (!event.eventId.trim() || !validTime(event.at) || event.at > input.through || !sequence.includes(event.kind)) {
      return invalid('invalid_event')
    }
    const professional = event.kind === 'no_show' ? input.originalProfessionalId : input.replacementProfessionalId
    if (event.professionalId !== professional) return invalid('professional_mismatch')
    const previous = unique.get(event.eventId)
    if (previous && (previous.kind !== event.kind || previous.at !== event.at)) return invalid('conflicting_replay')
    unique.set(event.eventId, event)
  }
  const events = [...unique.values()].sort((a, b) => a.at.localeCompare(b.at))
  for (let i = 0; i < events.length; i++) {
    if (events[i].kind !== sequence[i] || (i > 0 && events[i].at <= events[i - 1].at)) {
      return invalid('invalid_sequence')
    }
  }
  return {
    status: events.length === sequence.length ? 'COMPLETE_EVIDENCE' as const : 'INCOMPLETE_EVIDENCE' as const,
    reason: null,
    evidence: input.evidence,
    observedStages: events.length,
  }
}
