import type { AccountAuthorization } from '../operations/account-authorization'

export type HyperlocalIntent = Readonly<{ id: string; seekerAccountId: string; serviceCategory: string; locality: string; distanceKm: number; consentActive: boolean; state: 'UNSERVED' | 'MATCHED' | 'COMPLETED' }>
export type HyperlocalProvider = Readonly<{ tenantId: string; verified: boolean; active: boolean; serviceCategory: string; radiusKm: number }>
export type HyperlocalOrchestrationView = Readonly<{ intent: HyperlocalIntent; provider: HyperlocalProvider; matchId: string | null; providerRequestId: string | null; bookingId: string | null; completionId: string | null; audit: readonly string[] }>

/** Small local orchestration spine; all mutations require an authenticated actor. */
export class HyperlocalOrchestration {
  private provider: HyperlocalProvider
  private intent: HyperlocalIntent
  private matchId: string | null = null
  private providerRequestId: string | null = null
  private bookingId: string | null = null
  private completionId: string | null = null
  private readonly audit: string[] = []
  private readonly events: string[] = []
  constructor(provider: HyperlocalProvider, intent: HyperlocalIntent) { this.provider = provider; this.intent = intent }
  view(): HyperlocalOrchestrationView { return { intent: this.intent, provider: this.provider, matchId: this.matchId, providerRequestId: this.providerRequestId, bookingId: this.bookingId, completionId: this.completionId, audit: [...this.audit] } }
  durableEvents() { return [...this.events] }
  snapshot() { return { provider: this.provider, intent: this.intent, matchId: this.matchId, providerRequestId: this.providerRequestId, bookingId: this.bookingId, completionId: this.completionId, audit: [...this.audit], events: [...this.events] } }
  static restore(snapshot: ReturnType<HyperlocalOrchestration['snapshot']>) { const flow = new HyperlocalOrchestration(snapshot.provider, snapshot.intent); flow.matchId = snapshot.matchId; flow.providerRequestId = snapshot.providerRequestId; flow.bookingId = snapshot.bookingId; flow.completionId = snapshot.completionId; flow.audit.push(...snapshot.audit); flow.events.push(...snapshot.events); return flow }
  applyProviderRadiusChange(actor: AccountAuthorization, nextRadiusKm: number) {
    this.requireProvider(actor); if (!this.provider.verified || !this.provider.active) throw new Error('Provider must be verified and active')
    if (!Number.isFinite(nextRadiusKm) || nextRadiusKm < this.provider.radiusKm || nextRadiusKm > 100) throw new Error('Invalid radius change')
    if (nextRadiusKm === this.provider.radiusKm) return this.view()
    this.provider = { ...this.provider, radiusKm: nextRadiusKm }; this.audit.push(`provider_radius_changed:${actor.accountId}`); this.events.push('provider_service_radius_changed'); this.rematch(); return this.view()
  }
  accept(actor: AccountAuthorization) { this.requireProvider(actor); if (!this.providerRequestId) throw new Error('Provider request required'); if (!this.bookingId) { this.bookingId = `booking:${this.matchId}`; this.audit.push(`provider_accepted:${actor.accountId}`); this.events.push('provider_request_accepted') } return this.view() }
  complete(actor: AccountAuthorization) { this.requireProvider(actor); if (!this.bookingId) throw new Error('Booking required'); if (!this.completionId) { this.completionId = `completion:${this.bookingId}`; this.intent = { ...this.intent, state: 'COMPLETED' }; this.audit.push(`completion_verified:${actor.accountId}`); this.events.push('service_completed', 'completion_verified') } return this.view() }
  private rematch() { if (this.intent.state !== 'UNSERVED' || !this.intent.consentActive) return; if (this.provider.serviceCategory !== this.intent.serviceCategory || this.intent.distanceKm > this.provider.radiusKm) return; this.matchId ??= `match:${this.intent.id}`; this.providerRequestId ??= `request:${this.matchId}`; this.intent = { ...this.intent, state: 'MATCHED' }; this.audit.push('intent_rematched'); this.events.push('unresolved_intent_rematched', 'provider_request_created') }
  private requireProvider(actor: AccountAuthorization) { if (!actor || actor.accountId !== this.provider.tenantId) throw new Error('Provider authority required') }
}
