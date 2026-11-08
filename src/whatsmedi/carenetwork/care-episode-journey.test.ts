import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { createOperationalDatabase } from '../operations/testing/database';
import { authorizeAccountAccess, type AccountAuthorization } from '../operations/account-authorization';
import type { HealthContextAuthorization, HealthContextAuthorizationRepository } from '../health-context/authorization';
import type { HealthContextPurpose } from '../health-context/types';
import type { PersonId } from '../identity/types';
import { PROVIDER_TYPES, PROVIDER_ONBOARDING_CATEGORIES, type ProviderType } from '../provider-experience/provider-type-registry';
import { ServiceRequestContractEngine, type ProviderEligibility, type ServiceRequest } from './service-request-contract';
import { HealthContextConsentAuthority, SeekerProviderJourney, type CareNetworkRequestPort, type JourneyProjectionPort, type ProviderTargetResolver } from './seeker-provider-journey';
import { ProviderReferralJourney, type ReferralSourceResolver, type ReferralTargetResolver } from './provider-referral-journey';
import { CareEpisodeJourney, type EpisodeEligibilityPort } from './care-episode-journey';

let fixture: Awaited<ReturnType<typeof createOperationalDatabase>>;
let seeker: AccountAuthorization; let doctor: AccountAuthorization; let lab: AccountAuthorization; let outsider: AccountAuthorization;
const ids = { seeker: { account: randomUUID(), user: randomUUID() }, doctor: { account: randomUUID(), user: randomUUID() }, lab: { account: randomUUID(), user: randomUUID() }, outsider: { account: randomUUID(), user: randomUUID() } };
const personId = randomUUID() as PersonId;
const eligibility = (providerCategory: ProviderType): ProviderEligibility => ({ providerCategory, verificationStatus: 'verified', credentialsComplete: true, organisationVerified: true, paused: false });

class ConsentRepo implements HealthContextAuthorizationRepository {
  status: HealthContextAuthorization['status'] = 'active';
  async getAuthorization(accountId: string, requestedPerson: PersonId, actorType: HealthContextAuthorization['actorType'], actorId: string, purpose: HealthContextPurpose): Promise<HealthContextAuthorization | null> { return { accountId, personId: requestedPerson, actorType, actorId, purpose, relationship: 'synthetic', status: this.status, expiresAt: null }; }
}
class Network implements CareNetworkRequestPort { routed: ServiceRequest[] = []; responses: ServiceRequest[] = []; async route({ request }: { request: ServiceRequest }) { this.routed.push(request); } async respond({ request }: { request: ServiceRequest }) { this.responses.push(request); } }
class Projection implements JourneyProjectionPort { events: string[] = []; async project(input: { state: string }) { this.events.push(input.state); } }

function system() {
  const consentRepo = new ConsentRepo(); const network = new Network(); const projection = new Projection();
  const statuses = new Map([[doctor.accountId, eligibility('DOCTOR')], [lab.accountId, eligibility('DIAGNOSTIC_LAB')]]);
  const consent = new HealthContextConsentAuthority(consentRepo);
  const seekerTargets: ProviderTargetResolver = { async resolve(category) { return category === 'DOCTOR' ? { accountId: doctor.accountId, providerId: 'doctor-a', eligibility: eligibility('DOCTOR') } : null; } };
  const referralSources: ReferralSourceResolver = { async resolve(accountId) { return accountId === doctor.accountId ? { accountId, providerId: 'doctor-a', eligibility: statuses.get(accountId)! } : null; } };
  const referralTargets: ReferralTargetResolver = { async resolve(category) { return category === 'DIAGNOSTIC_LAB' ? { accountId: lab.accountId, providerId: 'lab-b', eligibility: statuses.get(lab.accountId)! } : null; } };
  const seekerProvider = new SeekerProviderJourney(new ServiceRequestContractEngine(() => new Date('2026-10-16T00:00:00.000Z')), consent, seekerTargets, network, projection, () => new Date('2026-10-16T00:00:00.000Z'));
  const referrals = new ProviderReferralJourney(new ServiceRequestContractEngine(() => new Date('2026-10-16T00:00:00.000Z')), consent, referralSources, referralTargets, network, projection, () => new Date('2026-10-16T00:00:00.000Z'));
  const activity: EpisodeEligibilityPort = { async resolve(accountId) { return statuses.get(accountId) ?? null; } };
  return { consentRepo, statuses, network, projection, episode: new CareEpisodeJourney(seekerProvider, referrals, consent, activity, () => new Date('2026-10-16T00:00:00.000Z')) };
}
function seekerRequest() { return { id: randomUUID(), idempotencyKey: randomUUID(), seekerIdentityRef: 'synthetic-seeker', seekerAccountId: 'server-bound', providerCategory: 'DOCTOR' as const, serviceDescriptor: 'synthetic doctor service', journeyId: randomUUID(), consentScope: 'care_coordination' as const, channel: 'web' as const, personId, purpose: 'care_coordination' as const }; }
function referral() { return { id: randomUUID(), idempotencyKey: randomUUID(), personId, purpose: 'care_coordination' as const, targetCategory: 'DIAGNOSTIC_LAB' as const, serviceDescriptor: 'synthetic laboratory partner service', journeyId: randomUUID(), channel: 'provider_workspace' as const }; }
async function expectCode(action: () => unknown | Promise<unknown>, code: string) { try { await action(); } catch (error) { expect(error).toMatchObject({ code }); return; } throw new Error(`Expected ${code}`); }
async function begun(s = system()) { const episodeId = randomUUID(); const started = await s.episode.begin(seeker, { episodeId, correlationId: `episode-${episodeId}`, request: seekerRequest() }); return { ...s, episodeId, started }; }
async function doctorAccepted(x: Awaited<ReturnType<typeof begun>>) { const initial = x.started.requests[0]; const ack = await x.episode.respondInitial(doctor, x.episodeId, x.started.version, initial.id, 'ACKNOWLEDGED'); return x.episode.respondInitial(doctor, x.episodeId, ack.version, initial.id, 'ACCEPTED'); }

beforeAll(async () => {
  fixture = await createOperationalDatabase();
  for (const entry of Object.values(ids)) await fixture.sql().query('insert into auth.users values($1,$2,now())', [entry.user, `910000${Math.floor(Math.random() * 999999)}`]);
  await fixture.sql().query('insert into accounts(id,owner_user_id) values($1,$2),($3,$4),($5,$6),($7,$8)', [ids.seeker.account, ids.seeker.user, ids.doctor.account, ids.doctor.user, ids.lab.account, ids.lab.user, ids.outsider.account, ids.outsider.user]);
  await fixture.sql().query("insert into profiles values($1,$2,'owner'),($3,$4,'owner'),($5,$6,'owner'),($7,$8,'owner')", [ids.seeker.user, ids.seeker.account, ids.doctor.user, ids.doctor.account, ids.lab.user, ids.lab.account, ids.outsider.user, ids.outsider.account]);
  seeker = await authorizeAccountAccess(fixture.db, { userId: ids.seeker.user, requestedAccountId: ids.seeker.account }); doctor = await authorizeAccountAccess(fixture.db, { userId: ids.doctor.user, requestedAccountId: ids.doctor.account }); lab = await authorizeAccountAccess(fixture.db, { userId: ids.lab.user, requestedAccountId: ids.lab.account }); outsider = await authorizeAccountAccess(fixture.db, { userId: ids.outsider.user, requestedAccountId: ids.outsider.account });
}, 30000);
afterAll(async () => fixture?.close());

describe('J3 multi-provider episode composition', () => {
  it('executes the synthetic seeker → doctor → laboratory trace with separate request states', async () => {
    const x = await begun(); const doctorDone = await doctorAccepted(x); const referralState = await x.episode.addReferral(doctor, x.episodeId, doctorDone.version, referral());
    const referralRequest = referralState.requests.find((item) => item.targetAccountId === lab.accountId)!;
    const labAck = await x.episode.respondReferral(lab, x.episodeId, referralState.version, referralRequest.id, 'ACKNOWLEDGED');
    const ready = await x.episode.respondReferral(lab, x.episodeId, labAck.version, referralRequest.id, 'ACCEPTED');
    expect(ready.status).toBe('COORDINATION_READY'); expect(ready.requests.map((item) => item.state)).toEqual(['ACCEPTED', 'ACCEPTED']);
    expect(await x.episode.prepareFollowUp(seeker, x.episodeId, ready.version, true)).toMatchObject({ status: 'prepared', writeHealthOS: false });
  });
  it('keeps provider status projections tenant-scoped and category registry universal', async () => {
    expect(PROVIDER_ONBOARDING_CATEGORIES).toHaveLength(14);
    expect(PROVIDER_TYPES).toEqual(expect.arrayContaining(PROVIDER_ONBOARDING_CATEGORIES.flatMap(item => item.providerType ? [item.providerType] : []))); const x = await begun();
    expect((await x.episode.providerView(doctor, x.episodeId)).requests).toHaveLength(1);
    await expectCode(() => x.episode.providerView(outsider, x.episodeId), 'forbidden');
    expect((await x.episode.seekerView(seeker, x.episodeId)).requests).toHaveLength(1);
  });
  it('aggregates a laboratory decline as partial decline without fabricating fulfilment', async () => {
    const x = await begun(); const doctorDone = await doctorAccepted(x); const r = await x.episode.addReferral(doctor, x.episodeId, doctorDone.version, referral()); const labRequest = r.requests.find((item) => item.targetAccountId === lab.accountId)!;
    const declined = await x.episode.respondReferral(lab, x.episodeId, r.version, labRequest.id, 'DECLINED');
    expect(declined.status).toBe('PARTIALLY_DECLINED'); await expectCode(() => x.episode.prepareFollowUp(seeker, x.episodeId, declined.version, true), 'not_ready');
  });
  it('does not allow a downstream referral when doctor declines', async () => {
    const x = await begun(); const initial = x.started.requests[0]; const declined = await x.episode.respondInitial(doctor, x.episodeId, x.started.version, initial.id, 'DECLINED');
    await expectCode(() => x.episode.addReferral(doctor, x.episodeId, declined.version, referral()), 'forbidden');
  });
  it('denies paused provider response, withdrawn consent and unauthorised cancellation', async () => {
    const x = await begun(); const initial = x.started.requests[0]; x.statuses.set(doctor.accountId, { ...eligibility('DOCTOR'), paused: true });
    await expectCode(() => x.episode.respondInitial(doctor, x.episodeId, x.started.version, initial.id, 'ACKNOWLEDGED'), 'provider_ineligible');
    x.consentRepo.status = 'revoked'; await expectCode(() => x.episode.addReferral(doctor, x.episodeId, x.started.version, referral()), 'consent_denied');
    await expectCode(() => x.episode.cancelInitial(outsider, x.episodeId, x.started.version, initial.id), 'forbidden');
  });
  it('allows seeker-only cancellation of a pending request', async () => { const x = await begun(); const cancelled = await x.episode.cancelInitial(seeker, x.episodeId, x.started.version, x.started.requests[0].id); expect(cancelled.status).toBe('CANCELLED'); });
  it('is replay-safe, rejects conflicting referral and stale episode versions', async () => {
    const x = await begun(); const doctorDone = await doctorAccepted(x); const input = referral(); const first = await x.episode.addReferral(doctor, x.episodeId, doctorDone.version, input);
    expect((await x.episode.addReferral(doctor, x.episodeId, first.version, input)).version).toBe(first.version);
    await expectCode(() => x.episode.addReferral(doctor, x.episodeId, first.version, { ...input, serviceDescriptor: 'conflict' }), 'idempotency_conflict');
    await expectCode(() => x.episode.addReferral(doctor, x.episodeId, 1, referral()), 'stale_version');
  });
  it('emits minimum-necessary audit and refuses fabricated readiness', async () => {
    const x = await begun(); const audit = x.episode.allAudit()[0]; expect(JSON.stringify(audit)).not.toContain('synthetic doctor service'); expect(JSON.stringify(audit)).not.toContain(personId);
    await expectCode(() => x.episode.prepareFollowUp(seeker, x.episodeId, x.started.version, false), 'not_ready');
  });
});
