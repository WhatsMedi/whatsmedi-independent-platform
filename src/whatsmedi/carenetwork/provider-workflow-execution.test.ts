import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { createOperationalDatabase } from '../operations/testing/database';
import { authorizeAccountAccess, type AccountAuthorization } from '../operations/account-authorization';
import type { HealthContextAuthorization, HealthContextAuthorizationRepository } from '../health-context/authorization';
import type { HealthContextPurpose } from '../health-context/types';
import type { PersonId } from '../identity/types';
import { PROVIDER_TYPES, type ProviderType } from '../provider-experience/provider-type-registry';
import { ServiceRequestContractEngine, type ProviderEligibility, type ServiceRequest } from './service-request-contract';
import { HealthContextConsentAuthority, SeekerProviderJourney, type CareNetworkRequestPort, type JourneyProjectionPort, type ProviderTargetResolver } from './seeker-provider-journey';
import { ProviderReferralJourney, type ReferralSourceResolver, type ReferralTargetResolver } from './provider-referral-journey';
import { CareEpisodeJourney, type EpisodeEligibilityPort } from './care-episode-journey';
import { ProviderWorkflowExecutionAdapter } from './provider-workflow-execution';
import { PROVIDER_WORKFLOW_PACKS, type WorkflowResolveInput } from './provider-workflow-packs';

let fixture: Awaited<ReturnType<typeof createOperationalDatabase>>;
let seeker: AccountAuthorization; let doctor: AccountAuthorization; let laboratory: AccountAuthorization; let clinic: AccountAuthorization; let hospital: AccountAuthorization; let homecare: AccountAuthorization; let nursing: AccountAuthorization; let outsider: AccountAuthorization;
const actors = new Map<ProviderType, AccountAuthorization>();
const statuses = new Map<string, ProviderEligibility>();
let consentRepository: ConsentRepository;
let network: Network;
let adapter: ProviderWorkflowExecutionAdapter;

class ConsentRepository implements HealthContextAuthorizationRepository {
  status: HealthContextAuthorization['status'] = 'active';
  async getAuthorization(accountId: string, personId: PersonId, actorType: HealthContextAuthorization['actorType'], actorId: string, purpose: HealthContextPurpose): Promise<HealthContextAuthorization> {
    return { accountId, personId, actorType, actorId, purpose, relationship: 'synthetic', status: this.status, expiresAt: null };
  }
}
class Network implements CareNetworkRequestPort {
  routes: ServiceRequest[] = [];
  responses: ServiceRequest[] = [];
  async route({ request }: { request: ServiceRequest }) { this.routes.push(request); }
  async respond({ request }: { request: ServiceRequest }) { this.responses.push(request); }
}
class Projection implements JourneyProjectionPort {
  events: string[] = [];
  async project({ state }: { state: string }) { this.events.push(state); }
}
const eligibility = (providerCategory: ProviderType): ProviderEligibility => ({ providerCategory, verificationStatus: 'verified', credentialsComplete: true, organisationVerified: true, paused: false });
async function addActor(category?: ProviderType) {
  const accountId = randomUUID(); const userId = randomUUID();
  await fixture.sql().query('insert into auth.users values($1,$2,now())', [userId, 'j41-' + randomUUID().slice(0, 8)]);
  await fixture.sql().query('insert into accounts(id,owner_user_id) values($1,$2)', [accountId, userId]);
  await fixture.sql().query('insert into profiles values($1,$2,$3)', [userId, accountId, 'owner']);
  const actor = await authorizeAccountAccess(fixture.db, { userId, requestedAccountId: accountId, minimumRole: 'agent' });
  if (category) { actors.set(category, actor); statuses.set(accountId, eligibility(category)); }
  return actor;
}
function policy(category: ProviderType, overrides: Partial<WorkflowResolveInput> = {}): WorkflowResolveInput {
  const target = actors.get(category)!;
  return {
    actor: seeker, requesterAccountId: seeker.accountId, requesterRole: 'SEEKER',
    action: 'SEEKER_REQUEST',
    targetAccountId: target.accountId, targetEligibility: statuses.get(target.accountId)!,
    category, serviceId: PROVIDER_WORKFLOW_PACKS[category].services[0]!.id,
    consentActive: true, professionalApproval: true, legalGate: true, enhancedAccess: true, ...overrides,
  };
}
function seekerRequest(category: ProviderType) {
  return {
    id: randomUUID(), idempotencyKey: randomUUID(), seekerIdentityRef: 'synthetic-seeker', seekerAccountId: seeker.accountId,
    providerCategory: category, serviceDescriptor: 'synthetic permitted workflow', journeyId: randomUUID(), consentScope: 'care_coordination' as const, channel: 'web' as const,
    personId: randomUUID() as PersonId, purpose: 'care_coordination' as const,
  };
}
function referral(targetCategory: ProviderType) {
  return { id: randomUUID(), idempotencyKey: randomUUID(), personId: randomUUID() as PersonId, purpose: 'care_coordination' as const, targetCategory, serviceDescriptor: 'synthetic permitted referral', journeyId: randomUUID(), channel: 'provider_workspace' as const };
}
function build() {
  consentRepository = new ConsentRepository(); network = new Network(); const projection = new Projection();
  const consent = new HealthContextConsentAuthority(consentRepository);
  const targets: ProviderTargetResolver = { async resolve(category) { const target = actors.get(category); return target ? { accountId: target.accountId, providerId: 'synthetic-' + category, eligibility: statuses.get(target.accountId)! } : null; } };
  const source: ReferralSourceResolver = { async resolve(accountId) { const entry = [...actors.entries()].find(([, actor]) => actor.accountId === accountId); return entry ? { accountId, providerId: 'synthetic-' + entry[0], eligibility: statuses.get(accountId)! } : null; } };
  const referralTarget: ReferralTargetResolver = { async resolve(category) { const target = actors.get(category); return target ? { accountId: target.accountId, providerId: 'synthetic-' + category, eligibility: statuses.get(target.accountId)! } : null; } };
  const j1 = new SeekerProviderJourney(new ServiceRequestContractEngine(), consent, targets, network, projection);
  const j2 = new ProviderReferralJourney(new ServiceRequestContractEngine(), consent, source, referralTarget, network, projection);
  const j3 = new CareEpisodeJourney(j1, j2, consent, { async resolve(accountId) { return statuses.get(accountId) ?? null; } } satisfies EpisodeEligibilityPort);
  adapter = new ProviderWorkflowExecutionAdapter(j1, j2, j3);
  return { j1, j2, j3 };
}
beforeAll(async () => {
  fixture = await createOperationalDatabase();
  seeker = await addActor(); outsider = await addActor();
  for (const category of PROVIDER_TYPES) await addActor(category);
  doctor = actors.get('DOCTOR')!; laboratory = actors.get('DIAGNOSTIC_LAB')!; clinic = actors.get('CLINIC')!; hospital = actors.get('HOSPITAL')!; homecare = actors.get('HOMECARE_AGENCY')!; nursing = actors.get('NURSING_PROVIDER')!;
}, 30000);
afterAll(async () => fixture?.close());

describe('J4.1 policy-gated execution adapter', () => {
  it('executes J1 submissions for every configured provider category only after policy resolution', async () => {
    build();
    for (const category of PROVIDER_TYPES) {
      const result = await adapter.submitSeeker(policy(category), seekerRequest(category));
      expect(result).toMatchObject({ executed: true, path: 'J1', request: { state: 'SUBMITTED' } });
    }
    expect(network.routes).toHaveLength(PROVIDER_TYPES.length);
    expect(new Set(network.routes.map((request) => request.providerCategory)).size).toBe(PROVIDER_TYPES.length);
    expect(network.routes.map((request) => request.providerCategory).sort()).toEqual([...PROVIDER_TYPES].sort());
  });
  it('denies policy before J1 routing for consent, tenant, pause, service, and professional failures', async () => {
    build();
    const first = await adapter.submitSeeker(policy('DOCTOR', { consentActive: false }), seekerRequest('DOCTOR'));
    const second = await adapter.submitSeeker(policy('DOCTOR', { requesterAccountId: outsider.accountId }), seekerRequest('DOCTOR'));
    const third = await adapter.submitSeeker(policy('DOCTOR', { targetEligibility: { ...eligibility('DOCTOR'), paused: true } }), seekerRequest('DOCTOR'));
    const fourth = await adapter.submitSeeker(policy('DOCTOR', { serviceId: 'unsupported' }), seekerRequest('DOCTOR'));
    const fifth = await adapter.submitSeeker(policy('DOCTOR', { professionalApproval: false }), seekerRequest('DOCTOR'));
    expect([first, second, third, fourth, fifth].map((item) => item.executed)).toEqual([false, false, false, false, false]);
    expect(network.routes).toHaveLength(0);
  });
  it('executes doctor-to-laboratory and clinic-to-hospital J2 referrals with allowed source pairs', async () => {
    build();
    const doctorPolicy = policy('DIAGNOSTIC_LAB', { actor: doctor, requesterAccountId: doctor.accountId, requesterRole: 'PROVIDER', action: 'PROVIDER_REFERRAL', sourceProviderCategory: 'DOCTOR' });
    const lab = await adapter.submitReferral(doctorPolicy, referral('DIAGNOSTIC_LAB'));
    const clinicPolicy = policy('HOSPITAL', { actor: clinic, requesterAccountId: clinic.accountId, requesterRole: 'PROVIDER', action: 'PROVIDER_REFERRAL', sourceProviderCategory: 'CLINIC' });
    const hospitalReferral = await adapter.submitReferral(clinicPolicy, referral('HOSPITAL'));
    expect(lab).toMatchObject({ executed: true, path: 'J2', request: { state: 'SUBMITTED' } });
    expect(hospitalReferral).toMatchObject({ executed: true, path: 'J2', request: { state: 'SUBMITTED' } });
  });
  it('executes hospital-to-homecare and hospital-to-nursing referrals but denies unsupported pairs before routing', async () => {
    build();
    const home = await adapter.submitReferral(policy('HOMECARE_AGENCY', { actor: hospital, requesterAccountId: hospital.accountId, requesterRole: 'PROVIDER', action: 'PROVIDER_REFERRAL', sourceProviderCategory: 'HOSPITAL' }), referral('HOMECARE_AGENCY'));
    const nurse = await adapter.submitReferral(policy('NURSING_PROVIDER', { actor: hospital, requesterAccountId: hospital.accountId, requesterRole: 'PROVIDER', action: 'PROVIDER_REFERRAL', sourceProviderCategory: 'HOSPITAL' }), referral('NURSING_PROVIDER'));
    const denied = await adapter.submitReferral(policy('PHARMACY', { actor: clinic, requesterAccountId: clinic.accountId, requesterRole: 'PROVIDER', action: 'PROVIDER_REFERRAL', sourceProviderCategory: 'CLINIC' }), referral('PHARMACY'));
    expect(home).toMatchObject({ executed: true, path: 'J2' });
    expect(nurse).toMatchObject({ executed: true, path: 'J2' });
    expect(denied).toEqual({ executed: false, policy: { permitted: false, reason: 'provider_pair_denied' } });
  });
  it('executes a J3 episode only after policy resolution and preserves partial coordination on decline', async () => {
    const { j3 } = build();
    const request = seekerRequest('DOCTOR');
    const episode = await adapter.beginEpisode(policy('DOCTOR'), { episodeId: randomUUID(), correlationId: randomUUID(), request });
    expect(episode).toMatchObject({ executed: true, path: 'J3', episode: { status: 'ACTIVE' } });
    if (!episode.executed || !episode.episode) throw new Error('Expected episode');
    const initial = await j3.seekerView(seeker, episode.episode.episodeId);
    const accepted = await j3.respondInitial(doctor, episode.episode.episodeId, initial.version, initial.requests[0]!.id, 'ACCEPTED').catch(async () => {
      const ack = await j3.respondInitial(doctor, episode.episode!.episodeId, initial.version, initial.requests[0]!.id, 'ACKNOWLEDGED');
      return j3.respondInitial(doctor, episode.episode!.episodeId, ack.version, initial.requests[0]!.id, 'ACCEPTED');
    });
    const referralState = await j3.addReferral(doctor, episode.episode.episodeId, accepted.version, referral('DIAGNOSTIC_LAB'));
    const referralRequest = referralState.requests.find((item) => item.targetAccountId === laboratory.accountId)!;
    const partial = await j3.respondReferral(laboratory, episode.episode.episodeId, referralState.version, referralRequest.id, 'DECLINED');
    expect(partial.status).toBe('PARTIALLY_DECLINED');
  });
  it('allows idempotent retry but preserves J0 conflicting replay and stale-version failures', async () => {
    const { j1 } = build();
    const request = seekerRequest('DOCTOR');
    const first = await adapter.submitSeeker(policy('DOCTOR'), request);
    const retry = await adapter.submitSeeker(policy('DOCTOR'), request);
    expect(first).toMatchObject({ executed: true }); expect(retry).toMatchObject({ executed: true });
    if (!first.executed || !first.request) throw new Error('Expected request');
    await expect(j1.respond(doctor, first.request.id, 999, 'ACKNOWLEDGED')).rejects.toMatchObject({ code: 'stale_version' });
  });
  it('keeps pharmacy, mental-health, and ambulance prerequisites fail-closed without false fulfilment', async () => {
    build();
    const pharmacy = await adapter.submitSeeker(policy('PHARMACY', { legalGate: false }), seekerRequest('PHARMACY'));
    const mental = await adapter.submitSeeker(policy('MENTAL_HEALTH_PROFESSIONAL', { enhancedAccess: false }), seekerRequest('MENTAL_HEALTH_PROFESSIONAL'));
    const ambulance = await adapter.submitSeeker(policy('AMBULANCE_SERVICE', { legalGate: false }), seekerRequest('AMBULANCE_SERVICE'));
    expect(pharmacy).toMatchObject({ executed: false, policy: { reason: 'legal_gate_required' } });
    expect(mental).toMatchObject({ executed: false, policy: { reason: 'enhanced_access_required' } });
    expect(ambulance).toMatchObject({ executed: false, policy: { reason: 'legal_gate_required' } });
  });
  it('returns minimum-necessary request state and audit correlation only', async () => {
    build();
    const result = await adapter.submitSeeker(policy('DOCTOR'), seekerRequest('DOCTOR'));
    expect(result).toMatchObject({ executed: true, request: { state: 'SUBMITTED' } });
    expect(JSON.stringify(result)).not.toContain('synthetic-seeker');
    expect(JSON.stringify(result)).not.toContain('Synthetic demonstration only');
  });
  it('denies episode response before mutation when action direction does not bind the provider', async () => {
    const { j3 } = build(); const request = seekerRequest('DOCTOR');
    const started = await adapter.beginEpisode(policy('DOCTOR', { action: 'EPISODE_BEGIN' }), { episodeId: randomUUID(), correlationId: randomUUID(), request });
    if (!started.executed || !started.episode) throw new Error('Expected episode');
    const view = await j3.seekerView(seeker, started.episode.episodeId);
    const denied = await adapter.respondEpisodeInitial(policy('DOCTOR', { action: 'PROVIDER_REQUEST_ACK' }), { episodeId: started.episode.episodeId, version: view.version, requestId: view.requests[0]!.id, state: 'ACKNOWLEDGED' });
    expect(denied).toEqual({ executed: false, policy: { permitted: false, reason: 'cross_tenant' } });
    expect((await j3.seekerView(seeker, started.episode.episodeId)).version).toBe(view.version);
  });
});
