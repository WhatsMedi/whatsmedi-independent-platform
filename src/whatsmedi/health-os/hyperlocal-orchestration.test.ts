import { describe, expect, it } from 'vitest'
import { HyperlocalOrchestration } from './hyperlocal-orchestration'

const actor = { accountId: 'lab-a', userId: 'user-lab-a', role: 'owner' as const }
describe('hyperlocal orchestration spine', () => {
  it('rematches an unresolved HbA1c intent after provider radius change and completes once', () => {
    const flow = new HyperlocalOrchestration(
      { tenantId: 'lab-a', verified: true, active: true, serviceCategory: 'DIAGNOSTICS', radiusKm: 4 },
      { id: 'intent-1', seekerAccountId: 'seeker-a', serviceCategory: 'DIAGNOSTICS', locality: 'GREATER_NOIDA_WEST', distanceKm: 5, consentActive: true, state: 'UNSERVED' },
    )
    expect(flow.view().intent.state).toBe('UNSERVED')
    const rematched = flow.applyProviderRadiusChange(actor, 6)
    expect(rematched).toMatchObject({ intent: { state: 'MATCHED' }, provider: { radiusKm: 6 }, matchId: 'match:intent-1' })
    const accepted = flow.accept(actor)
    expect(accepted.bookingId).toBe('booking:match:intent-1')
    const completed = flow.complete(actor)
    expect(completed.intent.state).toBe('COMPLETED')
    expect(flow.complete(actor).completionId).toBe(completed.completionId)
    expect(flow.view().audit.filter((x) => x === 'intent_rematched')).toHaveLength(1)
    expect(flow.durableEvents()).toEqual(['provider_service_radius_changed', 'unresolved_intent_rematched', 'provider_request_created', 'provider_request_accepted', 'service_completed', 'completion_verified'])
  })
  it('rejects foreign provider mutation and preserves unserved state', () => {
    const flow = new HyperlocalOrchestration({ tenantId: 'lab-a', verified: true, active: true, serviceCategory: 'DIAGNOSTICS', radiusKm: 4 }, { id: 'intent-2', seekerAccountId: 'seeker-a', serviceCategory: 'DIAGNOSTICS', locality: 'GREATER_NOIDA_WEST', distanceKm: 5, consentActive: true, state: 'UNSERVED' })
    expect(() => flow.applyProviderRadiusChange({ ...actor, accountId: 'lab-b' }, 6)).toThrow('Provider authority required')
    expect(flow.view().intent.state).toBe('UNSERVED')
  })

  it('replays the durable change event without duplicating the match or booking', () => {
    const flow = new HyperlocalOrchestration({ tenantId: 'lab-a', verified: true, active: true, serviceCategory: 'DIAGNOSTICS', radiusKm: 4 }, { id: 'intent-3', seekerAccountId: 'seeker-a', serviceCategory: 'DIAGNOSTICS', locality: 'GREATER_NOIDA_WEST', distanceKm: 5, consentActive: true, state: 'UNSERVED' })
    flow.applyProviderRadiusChange(actor, 6)
    const restored = HyperlocalOrchestration.restore(flow.snapshot())
    expect(restored.accept(actor).bookingId).toBe('booking:match:intent-3')
    expect(restored.accept(actor).bookingId).toBe('booking:match:intent-3')
    expect(restored.view().audit.filter((x) => x === 'intent_rematched')).toHaveLength(1)
  })
})
