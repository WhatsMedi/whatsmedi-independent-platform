import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { createOperationalDatabase } from '../operations/testing/database';
import { authorizeAccountAccess, type AccountAuthorization } from '../operations/account-authorization';
import type { HealthContextAuthorization, HealthContextAuthorizationRepository } from '../health-context/authorization';
import type { PersonId } from '../identity/types';
import { ServiceRequestContractEngine, type ProviderEligibility, type ServiceRequest } from './service-request-contract';
import { HealthContextConsentAuthority, SeekerProviderJourney, type CareNetworkRequestPort, type JourneyProjectionPort, type ProviderTargetResolver } from './seeker-provider-journey';
import { ProviderReferralJourney, type ReferralSourceResolver, type ReferralTargetResolver } from './provider-referral-journey';
import { CareEpisodeJourney, type EpisodeEligibilityPort } from './care-episode-journey';
import { ProviderWorkflowExecutionAdapter } from './provider-workflow-execution';
import { PROVIDER_WORKFLOW_PACKS, type WorkflowResolveInput } from './provider-workflow-packs';
import { EnterpriseBenefitJourney, EnterpriseBenefitJourneyError, type EnterpriseProgrammeAuthority } from './enterprise-benefit-journey';

let fixture: Awaited<ReturnType<typeof createOperationalDatabase>>;
let sponsor: AccountAuthorization; let beneficiary: AccountAuthorization; let doctor: AccountAuthorization; let outsider: AccountAuthorization;
let consentStatus: HealthContextAuthorization['status'] = 'active';
const eligibility: ProviderEligibility = { providerCategory: 'DOCTOR', verificationStatus: 'verified', credentialsComplete: true, organisationVerified: true, paused: false };

async function actor() {
  const accountId = randomUUID(); const userId = randomUUID();
  await fixture.sql().query('insert into auth.users values($1,$2,now())', [userId, `j5-${randomUUID().slice(0, 8)}`]);
  await fixture.sql().query('insert into accounts(id,owner_user_id) values($1,$2)', [accountId, userId]);
  await fixture.sql().query('insert into profiles values($1,$2,$3)', [userId, accountId, 'owner']);
  return authorizeAccountAccess(fixture.db, { userId, requestedAccountId: accountId, minimumRole: 'agent' });
}

class Consent implements HealthContextAuthorizationRepository {
  async getAuthorization(accountId: string, personId: PersonId, actorType: HealthContextAuthorization['actorType'], actorId: string, purpose: HealthContextAuthorization['purpose']) {
    return { accountId, personId, actorType, actorId, purpose, relationship: 'synthetic', status: consentStatus, expiresAt: null };
  }
}
class Network implements CareNetworkRequestPort { async route(_: { request: ServiceRequest }) {} async respond(_: { request: ServiceRequest }) {} }
class Projection implements JourneyProjectionPort { async project(_: { request: ServiceRequest; state: string; actor: AccountAuthorization }) {} }

function build(programmeEligible = true) {
  const consent = new HealthContextConsentAuthority(new Consent());
  const targets: ProviderTargetResolver = { async resolve() { return { accountId: doctor.accountId, providerId: 'doctor', eligibility }; } };
  const network = new Network(); const projection = new Projection();
  const j1 = new SeekerProviderJourney(new ServiceRequestContractEngine(), consent, targets, network, projection);
  const source: ReferralSourceResolver = { async resolve() { return null; } }; const referralTarget: ReferralTargetResolver = { async resolve() { return null; } };
  const j2 = new ProviderReferralJourney(new ServiceRequestContractEngine(), consent, source, referralTarget, network, projection);
  const j3 = new CareEpisodeJourney(j1, j2, consent, { async resolve() { return eligibility; } } satisfies EpisodeEligibilityPort);
  const authority: EnterpriseProgrammeAuthority = { async resolve({ sponsor: actor }) { return actor.accountId === sponsor.accountId ? { eligible: programmeEligible, version: 'programme-v1', validUntil: '2030-01-01T00:00:00.000Z', administrativeStatus: programmeEligible ? 'ELIGIBLE' : 'INELIGIBLE' } : null; } };
  return new EnterpriseBenefitJourney(authority, consent, new ProviderWorkflowExecutionAdapter(j1, j2, j3));
}

function policy(): Omit<WorkflowResolveInput, 'actor' | 'requesterAccountId' | 'requesterRole' | 'action'> {
  return { targetAccountId: doctor.accountId, targetEligibility: eligibility, category: 'DOCTOR', serviceId: PROVIDER_WORKFLOW_PACKS.DOCTOR.services[0]!.id, consentActive: true, professionalApproval: true, legalGate: true, enhancedAccess: true };
}
function request() {
  return { id: randomUUID(), idempotencyKey: randomUUID(), seekerIdentityRef: 'synthetic-beneficiary', seekerAccountId: beneficiary.accountId, providerCategory: 'DOCTOR' as const, serviceDescriptor: 'synthetic coordination', journeyId: randomUUID(), consentScope: 'care_coordination' as const, channel: 'web' as const, personId: randomUUID() as PersonId, purpose: 'care_coordination' as const };
}
function input(overrides: Partial<{ sponsor: unknown; beneficiary: unknown; policy: ReturnType<typeof policy>; request: ReturnType<typeof request> }> = {}) {
  const r = overrides.request ?? request();
  return { sponsor: overrides.sponsor ?? sponsor, beneficiary: overrides.beneficiary ?? beneficiary, programmeRef: 'synthetic-programme', beneficiaryIdentityRef: 'synthetic-beneficiary-reference', personId: r.personId, purpose: r.purpose, policy: overrides.policy ?? policy(), request: r };
}

beforeAll(async () => { fixture = await createOperationalDatabase(); sponsor = await actor(); beneficiary = await actor(); doctor = await actor(); outsider = await actor(); }, 30000);
afterAll(async () => fixture?.close());

describe('J5-A enterprise and beneficiary journey', () => {
  it('returns evidence-backed eligibility without clinical data', async () => {
    const result = await build().checkEligibility(sponsor, { programmeRef: 'synthetic-programme', beneficiaryIdentityRef: 'synthetic-beneficiary-reference', beneficiaryAccountId: beneficiary.accountId });
    expect(result).toEqual({ programmeRef: 'synthetic-programme', beneficiaryIdentityRef: 'synthetic-beneficiary-reference', eligibility: 'ELIGIBLE', version: 'programme-v1', validUntil: '2030-01-01T00:00:00.000Z' });
    expect(JSON.stringify(result)).not.toMatch(/diagnos|prescription|clinical/i);
  });
  it('coordinates only through the independent beneficiary and J4.2 policy gate', async () => {
    const result = await build().coordinate(input());
    expect(result.beneficiary.coordination).toBe('REQUEST_SUBMITTED');
    expect(result.sponsor).toMatchObject({ coordination: 'REQUEST_SUBMITTED', eligibility: 'ELIGIBLE' });
    expect(JSON.stringify(result.sponsor)).not.toContain('synthetic-beneficiary');
  });
  it('denies sponsor impersonation, cross-tenant requests, ineligibility, and revoked consent before submission', async () => {
    await expect(build().coordinate(input({ beneficiary: sponsor }))).rejects.toMatchObject({ code: 'forbidden' });
    await expect(build().coordinate(input({ request: { ...request(), seekerAccountId: outsider.accountId } }))).rejects.toMatchObject({ code: 'forbidden' });
    await expect(build(false).coordinate(input())).rejects.toMatchObject({ code: 'ineligible' });
    consentStatus = 'revoked'; await expect(build().coordinate(input())).rejects.toMatchObject({ code: 'consent_denied' }); consentStatus = 'active';
  });
  it('returns a non-mutating outcome when governed policy denies service coordination', async () => {
    const result = await build().coordinate(input({ policy: { ...policy(), consentActive: false } }));
    expect(result).toMatchObject({ beneficiary: { coordination: 'REQUEST_NOT_SUBMITTED' }, sponsor: { coordination: 'REQUEST_NOT_SUBMITTED' } });
  });
  it('separates sponsor administrative status from beneficiary request status and denies outsiders', async () => {
    const journey = build();
    const coordinated = await journey.coordinate(input());
    const sponsorView = journey.readSponsorStatus(sponsor, coordinated.sponsor.recordId);
    const beneficiaryView = journey.readBeneficiaryStatus(beneficiary, coordinated.beneficiary.recordId);
    expect(sponsorView).toEqual(coordinated.sponsor);
    expect(beneficiaryView).toEqual(coordinated.beneficiary);
    expect(JSON.stringify(sponsorView)).not.toContain('synthetic-beneficiary');
    await expect(Promise.resolve().then(() => journey.readSponsorStatus(outsider, coordinated.sponsor.recordId))).rejects.toMatchObject({ code: 'forbidden' });
    await expect(Promise.resolve().then(() => journey.readBeneficiaryStatus(outsider, coordinated.beneficiary.recordId))).rejects.toMatchObject({ code: 'forbidden' });
    await expect(Promise.resolve().then(() => journey.readSponsorStatus(sponsor, randomUUID()))).rejects.toMatchObject({ code: 'unknown_record' });
  });
  it('requires authentic account-authorisation objects', async () => {
    await expect(build().checkEligibility({ accountId: sponsor.accountId }, { programmeRef: 'p', beneficiaryIdentityRef: 'b', beneficiaryAccountId: beneficiary.accountId })).rejects.toBeInstanceOf(EnterpriseBenefitJourneyError);
  });
});
