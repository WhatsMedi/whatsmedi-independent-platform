import { randomUUID } from 'node:crypto';
import { isAccountAuthorization, type AccountAuthorization } from '../operations/account-authorization';
import { isProviderEligible, type ProviderEligibility, type ServiceRequest } from './service-request-contract';
import { SeekerProviderJourney } from './seeker-provider-journey';
import { ProviderReferralJourney } from './provider-referral-journey';
import { CareEpisodeJourney, type FollowUpHandoff } from './care-episode-journey';

export type FollowUpDecision = 'PENDING' | 'ACCEPTED' | 'DECLINED';
export type FollowUpOpportunity = Readonly<{
  id: string;
  idempotencyKey: string;
  recipientAccountId: string;
  episodeId: string;
  correlationId: string;
  decision: FollowUpDecision;
  writeHealthOS: false;
}>;

/** Durable Health Orbit/MediFlo integration remains outside this offline adapter. */
export interface FollowUpOpportunityPort {
  create(input: Omit<FollowUpOpportunity, 'id' | 'decision'>): Promise<FollowUpOpportunity>;
  resolve(input: { id: string; recipient: AccountAuthorization; decision: Extract<FollowUpDecision, 'ACCEPTED' | 'DECLINED'> }): Promise<FollowUpOpportunity>;
}

export type ClosedLoopAudit = Readonly<{
  correlationId: string;
  action: 'provider_declined' | 'seeker_cancelled' | 'referral_declined' | 'provider_held' | 'follow_up_prepared' | 'follow_up_decided';
  actorAccountId: string;
  requestId: string | null;
  episodeId: string | null;
  outcome: 'DECLINED' | 'CANCELLED' | 'HELD' | 'PENDING' | 'ACCEPTED' | 'DENIED';
  timestamp: string;
}>;

export class ClosedLoopRecoveryError extends Error {
  constructor(readonly code: 'unauthenticated' | 'forbidden' | 'follow_up_ineligible', message: string) { super(message); }
}

/**
 * A thin bidirectional adapter over approved J0–J3 transitions. It does not
 * introduce a healthcare lifecycle: unsupported clarification, dependency, or
 * clinical-completion transitions remain fail-closed in their source contracts.
 */
export class ClosedLoopRecovery {
  private readonly audit: ClosedLoopAudit[] = [];
  // This adapter is intentionally in-memory. Missing binding after a restart
  // is denied; a future durable adapter must recheck consent transactionally.
  private readonly followUpBindings = new Map<string, {
    episodeId: string; version: number; accountId: string; userId: string;
  }>();
  constructor(
    private readonly seekerProvider: SeekerProviderJourney,
    private readonly referrals: ProviderReferralJourney,
    private readonly episodes: CareEpisodeJourney,
    private readonly followUps: FollowUpOpportunityPort,
    private readonly now: () => Date = () => new Date()
  ) {}

  async declineProvider(actor: unknown, request: Pick<ServiceRequest, 'id' | 'version'>, seekerActor: unknown) {
    const provider = this.actor(actor); const seeker = this.actor(seekerActor); const declined = await this.seekerProvider.respond(provider, request.id, request.version, 'DECLINED');
    const seekerStatus = this.seekerProvider.getSeekerStatus(seeker, declined.id);
    this.record(provider, 'provider_declined', declined.id, null, 'DECLINED', declined.auditCorrelationId);
    return { request: pick(declined), seekerStatus };
  }

  async cancelSeeker(actor: unknown, request: Pick<ServiceRequest, 'id' | 'version'>) {
    const seeker = this.actor(actor); const cancelled = await this.seekerProvider.cancel(seeker, request.id, request.version);
    this.record(seeker, 'seeker_cancelled', cancelled.id, null, 'CANCELLED', cancelled.auditCorrelationId);
    return { request: pick(cancelled), seekerStatus: this.seekerProvider.getSeekerStatus(seeker, cancelled.id) };
  }

  async declineReferral(actor: unknown, request: Pick<ServiceRequest, 'id' | 'version'>, referringProvider: unknown) {
    const receiver = this.actor(actor); const source = this.actor(referringProvider); const declined = await this.referrals.respond(receiver, request.id, request.version, 'DECLINED');
    this.record(receiver, 'referral_declined', declined.id, null, 'DECLINED', declined.auditCorrelationId);
    return { request: pick(declined), sourceStatus: this.referrals.getSourceStatus(source, declined.id) };
  }

  holdForIneligibleProvider(actor: unknown, input: { requestId: string; correlationId: string; eligibility: ProviderEligibility }) {
    const authorised = this.actor(actor);
    if (isProviderEligible(input.eligibility)) throw new ClosedLoopRecoveryError('follow_up_ineligible', 'Provider is currently eligible; hold is not applicable');
    this.record(authorised, 'provider_held', input.requestId, null, 'HELD', input.correlationId);
    return { requestId: input.requestId, status: 'HELD' as const, downstreamAction: 'NONE' as const, correlationId: input.correlationId };
  }

  async prepareFollowUp(actor: unknown, input: { episodeId: string; version: number; idempotencyKey: string; verifiedSyntheticEvent: boolean }) {
    const recipient = this.actor(actor);
    if (!input.verifiedSyntheticEvent) throw new ClosedLoopRecoveryError('follow_up_ineligible', 'Verified synthetic service event required');
    await this.episodes.assertFollowUpRecipient(recipient, input.episodeId, input.version);
    const handoff: FollowUpHandoff = await this.episodes.prepareFollowUp(recipient, input.episodeId, input.version, true);
    const opportunity = await this.followUps.create({ idempotencyKey: input.idempotencyKey, recipientAccountId: recipient.accountId, episodeId: handoff.episodeId, correlationId: handoff.correlationId, writeHealthOS: false });
    if (opportunity.recipientAccountId !== recipient.accountId || opportunity.episodeId !== handoff.episodeId ||
        opportunity.correlationId !== handoff.correlationId || opportunity.idempotencyKey !== input.idempotencyKey) {
      throw new ClosedLoopRecoveryError('forbidden', 'Follow-up binding mismatch');
    }
    const previous = this.followUpBindings.get(opportunity.id);
    if (previous && (previous.episodeId !== handoff.episodeId || previous.accountId !== recipient.accountId ||
        previous.userId !== recipient.userId || previous.version !== input.version)) {
      throw new ClosedLoopRecoveryError('forbidden', 'Follow-up replay binding mismatch');
    }
    this.followUpBindings.set(opportunity.id, {
      episodeId: handoff.episodeId, version: input.version, accountId: recipient.accountId, userId: recipient.userId,
    });
    this.record(recipient, 'follow_up_prepared', null, handoff.episodeId, opportunity.decision, handoff.correlationId);
    return { handoff, opportunity };
  }

  async decideFollowUp(actor: unknown, input: { opportunityId: string; decision: Extract<FollowUpDecision, 'ACCEPTED' | 'DECLINED'> }) {
    const recipient = this.actor(actor);
    const binding = this.followUpBindings.get(input.opportunityId);
    if (!binding || binding.accountId !== recipient.accountId || binding.userId !== recipient.userId)
      throw new ClosedLoopRecoveryError('forbidden', 'Original follow-up recipient required');
    if (input.decision !== 'ACCEPTED' && input.decision !== 'DECLINED')
      throw new ClosedLoopRecoveryError('follow_up_ineligible', 'Unsupported follow-up decision');
    await this.episodes.assertFollowUpRecipient(recipient, binding.episodeId, binding.version);
    const opportunity = await this.followUps.resolve({ id: input.opportunityId, recipient, decision: input.decision });
    this.record(recipient, 'follow_up_decided', null, opportunity.episodeId, opportunity.decision, opportunity.correlationId);
    return opportunity;
  }

  allAudit() { return [...this.audit]; }
  private actor(value: unknown): AccountAuthorization { if (!isAccountAuthorization(value)) throw new ClosedLoopRecoveryError('unauthenticated', 'Authoritative actor required'); return value; }
  private record(actor: AccountAuthorization, action: ClosedLoopAudit['action'], requestId: string | null, episodeId: string | null, outcome: ClosedLoopAudit['outcome'], correlationId: string = randomUUID()) { this.audit.push({ correlationId, action, actorAccountId: actor.accountId, requestId, episodeId, outcome, timestamp: this.now().toISOString() }); }
}

function pick(request: ServiceRequest) { return { id: request.id, state: request.state, version: request.version, auditCorrelationId: request.auditCorrelationId }; }
