import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { createOperationalDatabase } from '../operations/testing/database';
import { authorizeAccountAccess, type AccountAuthorization } from '../operations/account-authorization';
import type { HealthContextAuthorization, HealthContextAuthorizationRepository } from '../health-context/authorization';
import type { HealthContextPurpose } from '../health-context/types';
import type { PersonId } from '../identity/types';
import type { ProviderType } from '../provider-experience/provider-type-registry';
import { ServiceRequestContractEngine, type ProviderEligibility, type ServiceRequest } from './service-request-contract';
import { HealthContextConsentAuthority, SeekerProviderJourney, type CareNetworkRequestPort, type JourneyProjectionPort, type ProviderTargetResolver } from './seeker-provider-journey';
import { ProviderReferralJourney, type ReferralSourceResolver, type ReferralTargetResolver } from './provider-referral-journey';
import { CareEpisodeJourney, type EpisodeEligibilityPort } from './care-episode-journey';
import { ProviderWorkflowExecutionAdapter } from './provider-workflow-execution';
import { PROVIDER_WORKFLOW_PACKS, type WorkflowResolveInput } from './provider-workflow-packs';
import { EnterpriseBenefitJourney, type EnterpriseProgrammeAuthority } from './enterprise-benefit-journey';

let fixture: Awaited<ReturnType<typeof createOperationalDatabase>>;
const actors = new Map<string, AccountAuthorization>();
const statuses = new Map<string, ProviderEligibility>();
let consentState: HealthContextAuthorization['status'] = 'active';
const traces: Record<string, unknown> = {};

const eligible = (providerCategory: ProviderType): ProviderEligibility => ({ providerCategory, verificationStatus: 'verified', credentialsComplete: true, organisationVerified: true, paused: false });

async function addActor(name: string, category?: ProviderType) {
  const userId = randomUUID(); const accountId = randomUUID();
  await fixture.sql().query('insert into auth.users values($1,$2,now())', [userId, `golden-${name}`]);
  await fixture.sql().query('insert into accounts(id,owner_user_id) values($1,$2)', [accountId, userId]);
  await fixture.sql().query('insert into profiles values($1,$2,$3)', [userId, accountId, 'owner']);
  const actor = await authorizeAccountAccess(fixture.db, { userId, requestedAccountId: accountId, minimumRole: 'agent' });
  actors.set(name, actor); if (category) statuses.set(accountId, eligible(category)); return actor;
}
function actor(name: string) { return actors.get(name)!; }

class ConsentRepo implements HealthContextAuthorizationRepository {
  async getAuthorization(accountId: string, personId: PersonId, actorType: HealthContextAuthorization['actorType'], actorId: string, purpose: HealthContextPurpose) {
    return { accountId, personId, actorType, actorId, purpose, relationship: 'synthetic', status: consentState, expiresAt: null };
  }
}
class Network implements CareNetworkRequestPort {
  routes: ServiceRequest[] = []; responses: ServiceRequest[] = [];
  async route({ request }: { request: ServiceRequest }) { this.routes.push(request); }
  async respond({ request }: { request: ServiceRequest }) { this.responses.push(request); }
}
class Projection implements JourneyProjectionPort { events: string[] = []; async project({ state }: { state: string }) { this.events.push(state); } }

function system() {
  const consent = new HealthContextConsentAuthority(new ConsentRepo()); const network = new Network(); const projection = new Projection();
  const categoryTarget: Record<string, string> = { DOCTOR: 'doctor', DIAGNOSTIC_LAB: 'lab', HOMECARE_AGENCY: 'homecare', NURSING_PROVIDER: 'nursing', PHARMACY: 'pharmacy' };
  const providerTargets: ProviderTargetResolver = { async resolve(category) { const name = categoryTarget[category]; const target = name ? actor(name) : null; return target ? { accountId: target.accountId, providerId: `synthetic-${name}`, eligibility: statuses.get(target.accountId)! } : null; } };
  const referralSources: ReferralSourceResolver = { async resolve(accountId) { const source = [...actors.values()].find((item) => item.accountId === accountId); const status = source ? statuses.get(source.accountId) : null; return source && status ? { accountId: source.accountId, providerId: `synthetic-source-${source.accountId}`, eligibility: status } : null; } };
  const referralTargets: ReferralTargetResolver = { async resolve(category) { const name = categoryTarget[category]; const target = name ? actor(name) : null; return target ? { accountId: target.accountId, providerId: `synthetic-${name}`, eligibility: statuses.get(target.accountId)! } : null; } };
  const j1 = new SeekerProviderJourney(new ServiceRequestContractEngine(), consent, providerTargets, network, projection);
  const j2 = new ProviderReferralJourney(new ServiceRequestContractEngine(), consent, referralSources, referralTargets, network, projection);
  const j3 = new CareEpisodeJourney(j1, j2, consent, { async resolve(accountId) { return statuses.get(accountId) ?? null; } } satisfies EpisodeEligibilityPort);
  const execution = new ProviderWorkflowExecutionAdapter(j1, j2, j3);
  const programme: EnterpriseProgrammeAuthority = { async resolve({ sponsor }) { return sponsor.accountId === actor('employer').accountId ? { eligible: true, version: 'synthetic-v1', validUntil: '2030-01-01T00:00:00.000Z', administrativeStatus: 'ELIGIBLE' } : null; } };
  return { consent, network, j1, j2, j3, enterprise: new EnterpriseBenefitJourney(programme, consent, execution) };
}

function seekerInput(category: ProviderType, seeker = actor('seeker')) {
  return { id: randomUUID(), idempotencyKey: randomUUID(), seekerIdentityRef: 'synthetic-seeker', seekerAccountId: seeker.accountId, providerCategory: category, serviceDescriptor: 'synthetic permitted coordination', journeyId: randomUUID(), consentScope: 'care_coordination' as const, channel: 'web' as const, personId: randomUUID() as PersonId, purpose: 'care_coordination' as const };
}
function referralInput(category: ProviderType, personId = randomUUID() as PersonId) {
  return { id: randomUUID(), idempotencyKey: randomUUID(), personId, purpose: 'care_coordination' as const, targetCategory: category, serviceDescriptor: 'synthetic permitted referral', journeyId: randomUUID(), channel: 'provider_workspace' as const };
}
async function accept(journey: SeekerProviderJourney | ProviderReferralJourney, provider: AccountAuthorization, request: ServiceRequest) {
  const acknowledged = await journey.respond(provider, request.id, request.version, 'ACKNOWLEDGED');
  return journey.respond(provider, acknowledged.id, acknowledged.version, 'ACCEPTED');
}

beforeAll(async () => {
  fixture = await createOperationalDatabase();
  await addActor('seeker'); await addActor('doctor', 'DOCTOR'); await addActor('lab', 'DIAGNOSTIC_LAB'); await addActor('hospital', 'HOSPITAL'); await addActor('homecare', 'HOMECARE_AGENCY'); await addActor('nursing', 'NURSING_PROVIDER'); await addActor('pharmacy', 'PHARMACY'); await addActor('employer'); await addActor('employee'); await addActor('outsider');
}, 30000);
afterAll(async () => fixture?.close());

describe('P0 functional delivery golden journeys', () => {
  it('A: executes patient → doctor → authorised seeker status', async () => {
    const s = system(); const request = await s.j1.submit(actor('seeker'), seekerInput('DOCTOR'));
    const accepted = await accept(s.j1, actor('doctor'), request); const status = s.j1.getSeekerStatus(actor('seeker'), accepted.id);
    traces.A = { functions: ['SeekerProviderJourney.submit', 'ServiceRequestContractEngine.transition', 'SeekerProviderJourney.respond'], state: status.state, audit: s.j1.contractAudit().map((event) => event.correlationId) };
    expect(status.state).toBe('ACCEPTED');
  });
  it('B: executes doctor → laboratory referral and authorised doctor status', async () => {
    const s = system(); const request = await s.j2.submit(actor('doctor'), referralInput('DIAGNOSTIC_LAB'));
    const accepted = await accept(s.j2, actor('lab'), request); const status = s.j2.getSourceStatus(actor('doctor'), accepted.id);
    traces.B = { functions: ['ProviderReferralJourney.submit', 'ServiceRequestContractEngine.transition', 'ProviderReferralJourney.respond'], state: status.state, audit: s.j2.allAudit().map((event) => event.correlationId) };
    expect(status.state).toBe('ACCEPTED');
  });
  it('C: executes hospital referrals to homecare and nursing with tenant-bound responses', async () => {
    const s = system(); const home = await s.j2.submit(actor('hospital'), referralInput('HOMECARE_AGENCY')); const nurse = await s.j2.submit(actor('hospital'), referralInput('NURSING_PROVIDER'));
    const homeAccepted = await accept(s.j2, actor('homecare'), home); const nurseAccepted = await accept(s.j2, actor('nursing'), nurse);
    traces.C = { functions: ['ProviderReferralJourney.submit', 'ProviderReferralJourney.respond'], states: [homeAccepted.state, nurseAccepted.state], audit: s.j2.allAudit().map((event) => event.correlationId) };
    expect([homeAccepted.state, nurseAccepted.state]).toEqual(['ACCEPTED', 'ACCEPTED']);
  });
  it('D: executes employer → eligible employee → laboratory with privacy-separated status', async () => {
    const s = system(); const employeeInput = seekerInput('DIAGNOSTIC_LAB', actor('employee'));
    const result = await s.enterprise.coordinate({ sponsor: actor('employer'), beneficiary: actor('employee'), programmeRef: 'synthetic-benefit', beneficiaryIdentityRef: 'synthetic-employee', personId: employeeInput.personId, purpose: employeeInput.purpose, policy: { targetAccountId: actor('lab').accountId, targetEligibility: statuses.get(actor('lab').accountId)!, category: 'DIAGNOSTIC_LAB', serviceId: PROVIDER_WORKFLOW_PACKS.DIAGNOSTIC_LAB.services[0]!.id, consentActive: true, professionalApproval: true, legalGate: true, enhancedAccess: true }, request: employeeInput });
    traces.D = { functions: ['EnterpriseBenefitJourney.coordinate', 'ProviderWorkflowExecutionAdapter.submitSeeker', 'SeekerProviderJourney.submit'], sponsor: result.sponsor, beneficiary: { coordination: result.beneficiary.coordination, correlationId: result.beneficiary.correlationId } };
    expect(result).toMatchObject({ sponsor: { coordination: 'REQUEST_SUBMITTED' }, beneficiary: { coordination: 'REQUEST_SUBMITTED' } });
    expect(JSON.stringify(result.sponsor)).not.toContain('synthetic-employee');
  });
  it('E: executes seeker → doctor → laboratory care episode and non-mutating follow-up handoff', async () => {
    const s = system(); const request = seekerInput('DOCTOR'); const episode = await s.j3.begin(actor('seeker'), { episodeId: randomUUID(), correlationId: randomUUID(), request });
    const initial = episode.requests[0]!; const ack = await s.j3.respondInitial(actor('doctor'), episode.episodeId, episode.version, initial.id, 'ACKNOWLEDGED'); const doctorAccepted = await s.j3.respondInitial(actor('doctor'), episode.episodeId, ack.version, initial.id, 'ACCEPTED');
    const referred = await s.j3.addReferral(actor('doctor'), episode.episodeId, doctorAccepted.version, referralInput('DIAGNOSTIC_LAB', request.personId)); const labRequest = referred.requests.find((item) => item.targetAccountId === actor('lab').accountId)!;
    const labAck = await s.j3.respondReferral(actor('lab'), episode.episodeId, referred.version, labRequest.id, 'ACKNOWLEDGED'); const ready = await s.j3.respondReferral(actor('lab'), episode.episodeId, labAck.version, labRequest.id, 'ACCEPTED'); const followUp = await s.j3.prepareFollowUp(actor('seeker'), episode.episodeId, ready.version, true);
    traces.E = { functions: ['CareEpisodeJourney.begin', 'CareEpisodeJourney.addReferral', 'CareEpisodeJourney.prepareFollowUp'], status: ready.status, followUp };
    expect(ready.status).toBe('COORDINATION_READY'); expect(followUp).toMatchObject({ status: 'prepared', writeHealthOS: false });
  });
  it('F: denies invalid actor, withdrawn consent, suspended provider, and invalid referral without routing', async () => {
    const s = system(); const routesBefore = s.network.routes.length;
    await expect(s.j1.submit({ accountId: actor('seeker').accountId }, seekerInput('DOCTOR'))).rejects.toMatchObject({ code: 'unauthenticated' });
    consentState = 'revoked'; await expect(s.j1.submit(actor('seeker'), seekerInput('DOCTOR'))).rejects.toMatchObject({ code: 'consent_denied' }); consentState = 'active';
    const episode = await s.j3.begin(actor('seeker'), { episodeId: randomUUID(), correlationId: randomUUID(), request: seekerInput('DOCTOR') }); statuses.set(actor('doctor').accountId, { ...eligible('DOCTOR'), paused: true }); await expect(s.j3.respondInitial(actor('doctor'), episode.episodeId, episode.version, episode.requests[0]!.id, 'ACKNOWLEDGED')).rejects.toMatchObject({ code: 'provider_ineligible' }); statuses.set(actor('doctor').accountId, eligible('DOCTOR'));
    await expect(s.j2.submit(actor('doctor'), referralInput('PHARMACY'))).rejects.toMatchObject({ code: 'route_denied' });
    traces.F = { functions: ['AccountAuthorization', 'HealthContextConsentAuthority', 'CareEpisodeJourney', 'ProviderReferralJourney'], outcomes: ['unauthenticated', 'consent_denied', 'provider_ineligible', 'route_denied'], downstreamRoutes: s.network.routes.length - routesBefore };
    expect(s.network.routes.length - routesBefore).toBe(1);
  });
  afterAll(() => { process.stdout.write(`WHATSMEDI_GOLDEN_TRACE=${JSON.stringify(traces)}\n`); });
});
