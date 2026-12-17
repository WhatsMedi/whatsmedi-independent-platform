import type { AccountAuthorization } from '../operations/account-authorization';
import { isAccountAuthorization } from '../operations/account-authorization';
import { isProviderEligible, type ProviderEligibility, type ServiceRequest } from './service-request-contract';
import { HealthContextConsentAuthority, SeekerProviderJourney } from './seeker-provider-journey';
import { ProviderReferralJourney } from './provider-referral-journey';

type SeekerRequestInput = Parameters<SeekerProviderJourney['submit']>[1];
type ReferralInput = Parameters<ProviderReferralJourney['submit']>[1];

export type CareEpisodeStatus = 'ACTIVE' | 'PARTIALLY_DECLINED' | 'COORDINATION_READY' | 'CANCELLED';
export type EpisodeEligibilityPort = { resolve(accountId: string): Promise<ProviderEligibility | null> };
export type FollowUpHandoff = Readonly<{ episodeId: string; correlationId: string; status: 'prepared'; requestIds: string[]; writeHealthOS: false }>;
export type EpisodeAudit = Readonly<{ episodeId: string; correlationId: string; actorId: string; accountId: string; action: 'created' | 'seeker_response' | 'referral_created' | 'referral_response' | 'follow_up_prepared'; timestamp: string }>;

type Episode = {
  id: string; seeker: AccountAuthorization; personId: SeekerRequestInput['personId']; purpose: SeekerRequestInput['purpose'];
  correlationId: string; version: number; status: CareEpisodeStatus; requests: Map<string, ServiceRequest>; createdAt: string; updatedAt: string;
};

export class CareEpisodeJourneyError extends Error {
  constructor(readonly code: 'unauthenticated' | 'forbidden' | 'consent_denied' | 'provider_ineligible' | 'stale_version' | 'invalid_episode' | 'not_ready', message: string) { super(message); }
}

/**
 * In-memory J3 coordinator. It composes J1 and J2 request contracts without
 * creating a new patient store, persistence layer, fulfilment engine, or Health OS write.
 */
export class CareEpisodeJourney {
  private readonly episodes = new Map<string, Episode>();
  private readonly audit: EpisodeAudit[] = [];
  constructor(
    private readonly seekerProvider: SeekerProviderJourney,
    private readonly referrals: ProviderReferralJourney,
    private readonly consent: HealthContextConsentAuthority,
    private readonly eligibility: EpisodeEligibilityPort,
    private readonly now: () => Date = () => new Date()
  ) {}

  async begin(actor: unknown, input: { episodeId: string; correlationId: string; request: SeekerRequestInput }) {
    this.requireActor(actor);
    if (this.episodes.has(input.episodeId)) throw new CareEpisodeJourneyError('invalid_episode', 'Episode ID already exists');
    const initial = await this.seekerProvider.submit(actor, input.request);
    const timestamp = this.now().toISOString();
    const episode: Episode = { id: input.episodeId, seeker: actor, personId: input.request.personId, purpose: input.request.purpose, correlationId: input.correlationId, version: 1, status: 'ACTIVE', requests: new Map([[initial.id, initial]]), createdAt: timestamp, updatedAt: timestamp };
    this.episodes.set(episode.id, episode);
    this.record(episode, actor, 'created');
    return this.view(episode);
  }

  async respondInitial(actor: unknown, episodeId: string, version: number, requestId: string, state: 'ACKNOWLEDGED' | 'ACCEPTED' | 'DECLINED') {
    const episode = await this.authorizeParticipant(actor, episodeId, version);
    await this.assertProvider(actor);
    const updated = await this.seekerProvider.respond(actor, requestId, this.request(episode, requestId).version, state);
    this.update(episode, updated); this.record(episode, actor as AccountAuthorization, 'seeker_response');
    return this.view(episode);
  }

  async addReferral(actor: unknown, episodeId: string, version: number, input: ReferralInput) {
    const episode = await this.authorizeParticipant(actor, episodeId, version);
    await this.assertConsent(episode);
    const sourceRequest = [...episode.requests.values()].find((request) => request.targetAccountId === (actor as AccountAuthorization).accountId && request.state === 'ACCEPTED');
    if (!sourceRequest) throw new CareEpisodeJourneyError('forbidden', 'Accepted provider participation required');
    const referral = await this.referrals.submit(actor, input);
    if (episode.requests.has(referral.id)) return this.view(episode);
    this.update(episode, referral); this.record(episode, actor as AccountAuthorization, 'referral_created');
    return this.view(episode);
  }

  async cancelInitial(actor: unknown, episodeId: string, version: number, requestId: string) {
    const episode = await this.authorizeParticipant(actor, episodeId, version);
    if ((actor as AccountAuthorization).accountId !== episode.seeker.accountId)
      throw new CareEpisodeJourneyError('forbidden', 'Episode seeker authority required');
    const updated = await this.seekerProvider.cancel(actor, requestId, this.request(episode, requestId).version);
    this.update(episode, updated); this.record(episode, actor as AccountAuthorization, 'seeker_response');
    return this.view(episode);
  }

  async respondReferral(actor: unknown, episodeId: string, version: number, requestId: string, state: 'ACKNOWLEDGED' | 'ACCEPTED' | 'DECLINED') {
    const episode = await this.authorizeParticipant(actor, episodeId, version);
    await this.assertProvider(actor);
    const updated = await this.referrals.respond(actor, requestId, this.request(episode, requestId).version, state);
    this.update(episode, updated); this.record(episode, actor as AccountAuthorization, 'referral_response');
    return this.view(episode);
  }

  async seekerView(actor: unknown, episodeId: string) {
    this.requireActor(actor); const episode = this.mustGet(episodeId);
    if (actor.accountId !== episode.seeker.accountId) throw new CareEpisodeJourneyError('forbidden', 'Episode seeker authority required');
    return this.view(episode);
  }

  async providerView(actor: unknown, episodeId: string) {
    this.requireActor(actor); const episode = this.mustGet(episodeId);
    const requests = [...episode.requests.values()].filter((request) => request.targetAccountId === actor.accountId || request.seekerAccountId === actor.accountId);
    if (!requests.length) throw new CareEpisodeJourneyError('forbidden', 'Episode participant authority required');
    return { episodeId: episode.id, status: episode.status, version: episode.version, requests: requests.map((request) => ({ id: request.id, state: request.state, version: request.version })) };
  }

  async prepareFollowUp(actor: unknown, episodeId: string, version: number, verifiedSyntheticPrerequisites: boolean): Promise<FollowUpHandoff> {
    const episode = await this.authorizeParticipant(actor, episodeId, version);
    await this.assertConsent(episode);
    if (!verifiedSyntheticPrerequisites || episode.status !== 'COORDINATION_READY') throw new CareEpisodeJourneyError('not_ready', 'Verified synthetic prerequisites required');
    this.record(episode, actor as AccountAuthorization, 'follow_up_prepared');
    return { episodeId: episode.id, correlationId: episode.correlationId, status: 'prepared', requestIds: [...episode.requests.keys()], writeHealthOS: false };
  }

  /** Read-time check for a seeker-bound synthetic follow-up. No state change. */
  async assertFollowUpRecipient(actor: unknown, episodeId: string, version: number) {
    this.requireActor(actor);
    const episode = await this.authorizeParticipant(actor, episodeId, version);
    if (actor.accountId !== episode.seeker.accountId || actor.userId !== episode.seeker.userId)
      throw new CareEpisodeJourneyError('forbidden', 'Original episode seeker required');
    await this.assertConsent(episode);
    if (episode.status !== 'COORDINATION_READY')
      throw new CareEpisodeJourneyError('not_ready', 'Episode is no longer ready');
  }

  allAudit() { return [...this.audit]; }

  private async authorizeParticipant(actor: unknown, episodeId: string, version: number) {
    this.requireActor(actor); const episode = this.mustGet(episodeId);
    if (episode.version !== version) throw new CareEpisodeJourneyError('stale_version', 'Episode version is stale');
    if (actor.accountId !== episode.seeker.accountId && ![...episode.requests.values()].some((request) => request.targetAccountId === actor.accountId)) throw new CareEpisodeJourneyError('forbidden', 'Episode participant authority required');
    return episode;
  }
  private async assertConsent(episode: Episode) {
    try { await this.consent.assertActive({ actor: episode.seeker, personId: episode.personId, purpose: episode.purpose }); }
    catch { throw new CareEpisodeJourneyError('consent_denied', 'Active episode consent required'); }
  }
  private async assertProvider(actor: unknown) {
    this.requireActor(actor); const status = await this.eligibility.resolve(actor.accountId);
    if (!status || !isProviderEligible(status)) throw new CareEpisodeJourneyError('provider_ineligible', 'Eligible active provider required');
  }
  private request(episode: Episode, requestId: string) {
    const request = episode.requests.get(requestId); if (!request) throw new CareEpisodeJourneyError('invalid_episode', 'Episode request not found'); return request;
  }
  private update(episode: Episode, request: ServiceRequest) {
    episode.requests.set(request.id, request); episode.version += 1; episode.updatedAt = this.now().toISOString();
    const states = [...episode.requests.values()].map((item) => item.state);
    episode.status = states.some((state) => state === 'DECLINED') ? 'PARTIALLY_DECLINED' : states.every((state) => state === 'ACCEPTED') ? 'COORDINATION_READY' : states.some((state) => state === 'CANCELLED') ? 'CANCELLED' : 'ACTIVE';
  }
  private view(episode: Episode) { return { episodeId: episode.id, correlationId: episode.correlationId, status: episode.status, version: episode.version, requests: [...episode.requests.values()].map((request) => ({ id: request.id, state: request.state, version: request.version, targetAccountId: request.targetAccountId })) }; }
  private record(episode: Episode, actor: AccountAuthorization, action: EpisodeAudit['action']) { this.audit.push({ episodeId: episode.id, correlationId: episode.correlationId, actorId: actor.userId, accountId: actor.accountId, action, timestamp: this.now().toISOString() }); }
  private requireActor(actor: unknown): asserts actor is AccountAuthorization { if (!isAccountAuthorization(actor)) throw new CareEpisodeJourneyError('unauthenticated', 'Authoritative actor required'); }
  private mustGet(episodeId: string) { const episode = this.episodes.get(episodeId); if (!episode) throw new CareEpisodeJourneyError('invalid_episode', 'Episode not found'); return episode; }
}
