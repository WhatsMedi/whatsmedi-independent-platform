import { randomUUID } from 'node:crypto';
import { createOperationalDatabase } from '@/whatsmedi/operations/testing/database';
import { authorizeAccountAccess, type AccountAuthorization } from '@/whatsmedi/operations/account-authorization';
import type { HealthContextAuthorization, HealthContextAuthorizationRepository } from '@/whatsmedi/health-context/authorization';
import type { HealthContextPurpose } from '@/whatsmedi/health-context/types';
import type { PersonId } from '@/whatsmedi/identity/types';
import type { ProviderType } from '@/whatsmedi/provider-experience/provider-type-registry';
import { ServiceRequestContractEngine, type ProviderEligibility, type ServiceRequest } from '@/whatsmedi/carenetwork/service-request-contract';
import { HealthContextConsentAuthority, SeekerProviderJourney, type CareNetworkRequestPort, type JourneyProjectionPort, type ProviderTargetResolver } from '@/whatsmedi/carenetwork/seeker-provider-journey';
import { ProviderReferralJourney, type ReferralSourceResolver, type ReferralTargetResolver } from '@/whatsmedi/carenetwork/provider-referral-journey';
import { CareEpisodeJourney, CareEpisodeJourneyError, type EpisodeEligibilityPort } from '@/whatsmedi/carenetwork/care-episode-journey';
import { ProviderWorkflowExecutionAdapter } from '@/whatsmedi/carenetwork/provider-workflow-execution';
import { requireAuthorizedProvider } from '@/whatsmedi/provider-experience/page-auth';

export const runtime = 'nodejs';
const scenarios = ['success', 'laboratory_decline', 'consent_withdrawn', 'paused_provider', 'unauthorised_actor'] as const;
type Scenario = (typeof scenarios)[number];
const activeAccounts = new Set<string>();
const lastRunAt = new Map<string, number>();
const RATE_WINDOW_MS = 1_500;
function enabled() { return process.env.NODE_ENV !== 'production' && process.env.WHATSMEDI_ENABLE_CARE_EPISODE_DEMO === 'true'; }
function eligible(providerCategory: ProviderType): ProviderEligibility { return { providerCategory, verificationStatus: 'verified', credentialsComplete: true, organisationVerified: true, paused: false }; }
class ConsentFixture implements HealthContextAuthorizationRepository {
  status: HealthContextAuthorization['status'] = 'active';
  async getAuthorization(accountId: string, personId: PersonId, actorType: HealthContextAuthorization['actorType'], actorId: string, purpose: HealthContextPurpose): Promise<HealthContextAuthorization> { return { accountId, personId, actorType, actorId, purpose, relationship: 'offline-synthetic', status: this.status, expiresAt: null }; }
}
class NetworkFixture implements CareNetworkRequestPort {
  async route(_: { request: ServiceRequest }): Promise<void> {
    void _
  }
  async respond(_: { request: ServiceRequest; provider: AccountAuthorization; state: 'ACKNOWLEDGED' | 'ACCEPTED' | 'DECLINED' }): Promise<void> {
    void _
  }
}
class ProjectionFixture implements JourneyProjectionPort {
  async project(_: { request: ServiceRequest; state: import('@/whatsmedi/operations/journey-state').JourneyState; actor: AccountAuthorization }): Promise<void> {
    void _
  }
}
async function actor(fixture: Awaited<ReturnType<typeof createOperationalDatabase>>, label: string) {
  const accountId = randomUUID(); const userId = randomUUID();
  await fixture.sql().query('insert into auth.users values($1,$2,now())', [userId, 'offline-' + label + '-' + randomUUID().slice(0, 8)]);
  await fixture.sql().query('insert into accounts(id,owner_user_id) values($1,$2)', [accountId, userId]);
  await fixture.sql().query('insert into profiles values($1,$2,$3)', [userId, accountId, 'owner']);
  return authorizeAccountAccess(fixture.db, { userId, requestedAccountId: accountId, minimumRole: 'agent' });
}
function scenarioFrom(value: unknown): Scenario | null { return typeof value === 'string' && (scenarios as readonly string[]).includes(value) ? value as Scenario : null; }
function safeError(error: unknown) { return error instanceof CareEpisodeJourneyError ? error.code : 'demo_execution_failed'; }
function display(scenario: Scenario, state: { episodeId: string; status: string; version: number; requests: readonly { id: string; state: string; version: number; targetAccountId: string }[] }, correlationId: string, message: string, denied: string | null, episode: CareEpisodeJourney, followUp?: { status: string; writeHealthOS: false }) {
  return {
    scenario,
    participants: [{ label: 'Synthetic seeker', tenant: 'Synthetic seeker tenant' }, { label: 'Synthetic doctor', tenant: 'Synthetic doctor tenant' }, { label: 'Synthetic diagnostic laboratory', tenant: 'Synthetic diagnostic laboratory tenant' }],
    episode: { id: state.episodeId, status: state.status, version: state.version, requests: state.requests.map((request) => ({ id: request.id, state: request.state, version: request.version })) },
    consentBoundary: denied === 'consent_denied' ? 'withdrawn — action denied' : 'active',
    audit: episode.allAudit().map(({ action, correlationId: auditCorrelation }) => ({ action, correlationId: auditCorrelation })),
    correlationId, followUp: followUp ? { status: followUp.status, writeHealthOS: followUp.writeHealthOS } : { status: 'not prepared', writeHealthOS: false }, message, denied,
  };
}
async function runSyntheticEpisode(scenario: Scenario) {
  const fixture = await createOperationalDatabase();
  try {
    const seeker = await actor(fixture, 'seeker'); const doctor = await actor(fixture, 'doctor'); const laboratory = await actor(fixture, 'laboratory'); const outsider = await actor(fixture, 'outsider');
    const personId = randomUUID() as PersonId; const consentFixture = new ConsentFixture();
    const statuses = new Map<string, ProviderEligibility>([[doctor.accountId, eligible('DOCTOR')], [laboratory.accountId, eligible('DIAGNOSTIC_LAB')]]);
    const consent = new HealthContextConsentAuthority(consentFixture);
    const target: ProviderTargetResolver = { async resolve(category) { return category === 'DOCTOR' ? { accountId: doctor.accountId, providerId: 'synthetic-doctor', eligibility: statuses.get(doctor.accountId)! } : null; } };
    const source: ReferralSourceResolver = { async resolve(accountId) { return accountId === doctor.accountId ? { accountId, providerId: 'synthetic-doctor', eligibility: statuses.get(accountId)! } : null; } };
    const referralTarget: ReferralTargetResolver = { async resolve(category) { return category === 'DIAGNOSTIC_LAB' ? { accountId: laboratory.accountId, providerId: 'synthetic-diagnostic-laboratory', eligibility: statuses.get(laboratory.accountId)! } : null; } };
    const network = new NetworkFixture(); const projection = new ProjectionFixture();
    const seekerProvider = new SeekerProviderJourney(new ServiceRequestContractEngine(), consent, target, network, projection);
    const referrals = new ProviderReferralJourney(new ServiceRequestContractEngine(), consent, source, referralTarget, network, projection);
    const episode = new CareEpisodeJourney(seekerProvider, referrals, consent, { async resolve(accountId) { return statuses.get(accountId) ?? null; } } satisfies EpisodeEligibilityPort);
    const workflow = new ProviderWorkflowExecutionAdapter(seekerProvider, referrals, episode);
    const policy = (actor: AccountAuthorization, action: import('@/whatsmedi/carenetwork/provider-workflow-packs').WorkflowAction, category: ProviderType, target: AccountAuthorization, requester: AccountAuthorization, requesterRole: 'SEEKER' | 'PROVIDER', sourceProviderCategory?: ProviderType) => ({ actor, action, requesterAccountId: requester.accountId, requesterRole, sourceProviderCategory, targetAccountId: target.accountId, targetEligibility: statuses.get(target.accountId)!, category, serviceId: category === 'DOCTOR' ? 'consultation' : 'testing_request', consentActive: consentFixture.status === 'active', professionalApproval: true, legalGate: true, enhancedAccess: true });
    const episodeId = randomUUID(); const correlationId = 'offline-demo-' + randomUUID();
    const startedAction = await workflow.beginEpisode(policy(seeker, 'EPISODE_BEGIN', 'DOCTOR', doctor, seeker, 'SEEKER'), { episodeId, correlationId, request: { id: randomUUID(), idempotencyKey: randomUUID(), seekerIdentityRef: 'synthetic-seeker', seekerAccountId: seeker.accountId, providerCategory: 'DOCTOR', serviceDescriptor: 'Synthetic demonstration only', journeyId: randomUUID(), consentScope: 'care_coordination', channel: 'web', personId, purpose: 'care_coordination' } });
    if (!startedAction.executed || !startedAction.episode) throw new Error('Policy denied synthetic episode');
    const started = await episode.seekerView(seeker, episodeId);
    const initial = started.requests[0]!;
    if (scenario === 'paused_provider') {
      statuses.set(doctor.accountId, { ...eligible('DOCTOR'), paused: true });
      try { await workflow.respondEpisodeInitial(policy(doctor, 'PROVIDER_REQUEST_ACK', 'DOCTOR', doctor, seeker, 'SEEKER'), { episodeId, version: started.version, requestId: initial.id, state: 'ACKNOWLEDGED' }); } catch (error) { return display(scenario, started, correlationId, 'Provider response safely denied', safeError(error), episode); }
    }
    if (scenario === 'unauthorised_actor') {
      try { await episode.providerView(outsider, episodeId); } catch (error) { return display(scenario, started, correlationId, 'Unauthorised provider view safely denied', safeError(error), episode); }
    }
    const acknowledged = await workflow.respondEpisodeInitial(policy(doctor, 'PROVIDER_REQUEST_ACK', 'DOCTOR', doctor, seeker, 'SEEKER'), { episodeId, version: started.version, requestId: initial.id, state: 'ACKNOWLEDGED' });
    if (!acknowledged.executed || !acknowledged.episode) throw new Error('Policy denied acknowledgement');
    const accepted = await workflow.respondEpisodeInitial(policy(doctor, 'PROVIDER_REQUEST_DECISION', 'DOCTOR', doctor, seeker, 'SEEKER'), { episodeId, version: acknowledged.episode.version, requestId: initial.id, state: 'ACCEPTED' });
    if (!accepted.executed || !accepted.episode) throw new Error('Policy denied acceptance');
    if (scenario === 'consent_withdrawn') {
      consentFixture.status = 'revoked';
      try { await workflow.addEpisodeReferral(policy(doctor, 'PROVIDER_REFERRAL', 'DIAGNOSTIC_LAB', laboratory, doctor, 'PROVIDER', 'DOCTOR'), { episodeId, version: accepted.episode.version, referral: { id: randomUUID(), idempotencyKey: randomUUID(), personId, purpose: 'care_coordination', targetCategory: 'DIAGNOSTIC_LAB', serviceDescriptor: 'Synthetic demonstration only', journeyId: randomUUID(), channel: 'provider_workspace' } }); } catch (error) { return display(scenario, await episode.seekerView(seeker, episodeId), correlationId, 'Consent withdrawal safely denied referral', safeError(error), episode); }
    }
    const referred = await workflow.addEpisodeReferral(policy(doctor, 'PROVIDER_REFERRAL', 'DIAGNOSTIC_LAB', laboratory, doctor, 'PROVIDER', 'DOCTOR'), { episodeId, version: accepted.episode.version, referral: { id: randomUUID(), idempotencyKey: randomUUID(), personId, purpose: 'care_coordination', targetCategory: 'DIAGNOSTIC_LAB', serviceDescriptor: 'Synthetic demonstration only', journeyId: randomUUID(), channel: 'provider_workspace' } });
    if (!referred.executed || !referred.episode) throw new Error('Policy denied referral');
    const referral = (await episode.seekerView(seeker, episodeId)).requests.find((request) => request.targetAccountId === laboratory.accountId)!;
    const laboratoryState = scenario === 'laboratory_decline' ? 'DECLINED' : 'ACKNOWLEDGED';
    const laboratoryResponse = await workflow.respondEpisodeReferral(policy(laboratory, 'PROVIDER_REFERRAL_ACK', 'DIAGNOSTIC_LAB', laboratory, doctor, 'PROVIDER'), { episodeId, version: referred.episode.version, requestId: referral.id, state: laboratoryState });
    if (!laboratoryResponse.executed || !laboratoryResponse.episode) throw new Error('Policy denied laboratory response');
    if (scenario === 'laboratory_decline') return display(scenario, await episode.seekerView(seeker, episodeId), correlationId, 'Laboratory declined; episode remains safely incomplete', 'laboratory_declined', episode);
    const completed = await workflow.respondEpisodeReferral(policy(laboratory, 'PROVIDER_REFERRAL_DECISION', 'DIAGNOSTIC_LAB', laboratory, doctor, 'PROVIDER'), { episodeId, version: laboratoryResponse.episode.version, requestId: referral.id, state: 'ACCEPTED' });
    if (!completed.executed || !completed.episode) throw new Error('Policy denied laboratory acceptance');
    const followUp = await episode.prepareFollowUp(seeker, episodeId, completed.episode.version, true);
    return display(scenario, await episode.seekerView(seeker, episodeId), correlationId, 'Coordination ready; follow-up is prepared only', null, episode, followUp);
  } finally { await fixture.close(); }
}
export async function POST(request: Request) {
  if (!enabled()) return new Response(null, { status: 404 });
  if (request.headers.get('origin') !== new URL(request.url).origin) return new Response(null, { status: 403 });
  let authorization: AccountAuthorization;
  try { ({ authorization } = await requireAuthorizedProvider()); } catch { return new Response(null, { status: 401 }); }
  const now = Date.now();
  if (activeAccounts.has(authorization.accountId) || now - (lastRunAt.get(authorization.accountId) ?? 0) < RATE_WINDOW_MS) return Response.json({ error: { code: 'demo_rate_limited', message: 'Please wait briefly.' } }, { status: 429 });
  let body: unknown;
  try { body = await request.json(); } catch { return Response.json({ error: { code: 'invalid_demo_request', message: 'Invalid request.' } }, { status: 400 }); }
  const scenario = scenarioFrom(typeof body === 'object' && body !== null ? (body as { scenario?: unknown }).scenario : undefined);
  if (!scenario) return Response.json({ error: { code: 'invalid_demo_scenario', message: 'Invalid scenario.' } }, { status: 400 });
  activeAccounts.add(authorization.accountId); lastRunAt.set(authorization.accountId, now);
  try { return Response.json({ data: await runSyntheticEpisode(scenario) }); }
  catch { return Response.json({ error: { code: 'demo_execution_failed', message: 'Synthetic demonstration could not run.' } }, { status: 500 }); }
  finally { activeAccounts.delete(authorization.accountId); }
}
