export type MatchedIntentGate5Context = Readonly<{ intentId: string; accountId: string; personId: string; contactId: string; providerId: string; serviceId: string; appointmentType: string; scheduledAt: string; correlationId: string; causationId: string; idempotencyKey: string }>
export type MatchedIntentGate5Loaders = Readonly<{ loadIntent(id: string): Promise<{ journeyStatus: string; context: MatchedIntentGate5Context } | null>; executeGate5(context: MatchedIntentGate5Context): Promise<{ actionExecutionId: string; appointmentId: string; providerRequestId: string }> }>

/** Bridges persisted MATCHED demand into the existing Gate 5 runtime; Gate 5 owns all writes. */
export async function executeGate5ForMatchedHealthcareIntent(intentId: string, loaders: MatchedIntentGate5Loaders) {
  const loaded = await loaders.loadIntent(intentId)
  if (!loaded) throw new Error('Healthcare intent not found')
  if (loaded.journeyStatus !== 'MATCHED') throw new Error('Healthcare intent is not matched')
  return loaders.executeGate5(loaded.context)
}

export const executeGate5ForMatchedIntent = executeGate5ForMatchedHealthcareIntent

