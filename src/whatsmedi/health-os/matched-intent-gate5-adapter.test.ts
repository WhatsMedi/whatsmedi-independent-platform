import { describe, expect, it } from 'vitest'
import { executeGate5ForMatchedHealthcareIntent } from './matched-intent-gate5-adapter'

describe('matched intent Gate 5 adapter', () => {
  it('rejects non-matched intents and delegates matched intents to canonical Gate 5', async () => {
    const calls: string[] = []
    await expect(executeGate5ForMatchedHealthcareIntent('intent-a', { loadIntent: async () => ({ journeyStatus: 'UNSERVED', context: {} as never }), executeGate5: async () => { calls.push('execute'); return { actionExecutionId: 'a', appointmentId: 'b', providerRequestId: 'c' } } })).rejects.toThrow('not matched')
    const result = await executeGate5ForMatchedHealthcareIntent('intent-a', { loadIntent: async () => ({ journeyStatus: 'MATCHED', context: {} as never }), executeGate5: async () => { calls.push('execute'); return { actionExecutionId: 'a', appointmentId: 'b', providerRequestId: 'c' } } })
    expect(result.providerRequestId).toBe('c')
    expect(calls).toEqual(['execute'])
  })
})
