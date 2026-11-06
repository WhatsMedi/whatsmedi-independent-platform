export type HyperlocalActionClaimInput = Readonly<{ accountId: string; intentId: string; personId: string; contactId: string; providerId: string; appointmentType: string; scheduledAt: string; correlationId: string; eventId: string; rematchReason: string }>

/** Builds only the canonical claim_whatsmedi_action payload; Gate 5 remains authoritative. */
export function buildActionClaimFromHealthcareIntent(input: HyperlocalActionClaimInput) {
  const idempotencyKey = `hyperlocal:${input.intentId}:${input.providerId}:${input.eventId}`
  return Object.freeze({
    actionId: 'appointment.create',
    accountId: input.accountId,
    personId: input.personId,
    actorId: input.personId,
    contactId: input.contactId,
    correlationId: input.correlationId,
    idempotencyKey,
    userConfirmed: true,
    input: { providerId: input.providerId, appointmentType: input.appointmentType, scheduledAt: input.scheduledAt, intentId: input.intentId, rematchReason: input.rematchReason, causationId: input.eventId },
  })
}
