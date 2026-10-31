import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { createOperationalDatabase } from '../operations/testing/database';
import { authorizeAccountAccess, type AccountAuthorization } from '../operations/account-authorization';
import type { HealthContextAuthorization, HealthContextAuthorizationRepository } from '../health-context/authorization';
import type { HealthContextPurpose } from '../health-context/types';
import type { PersonId } from '../identity/types';
import type { ProviderType } from '../provider-experience/provider-type-registry';
import { ServiceRequestContractEngine, type ProviderEligibility, type ServiceRequest } from './service-request-contract';
import { HealthContextConsentAuthority, type CareNetworkRequestPort, type JourneyProjectionPort } from './seeker-provider-journey';
import { ProviderReferralJourney, type ReferralSourceResolver, type ReferralTargetResolver } from './provider-referral-journey';

let fixture: Awaited<ReturnType<typeof createOperationalDatabase>>;
let source: AccountAuthorization;
let target: AccountAuthorization;
let outsider: AccountAuthorization;
const sourceIds = { account: randomUUID(), user: randomUUID() };
const targetIds = { account: randomUUID(), user: randomUUID() };
const outsiderIds = { account: randomUUID(), user: randomUUID() };
const personId = randomUUID() as PersonId;

const eligibility = (providerCategory: ProviderType): ProviderEligibility => ({ providerCategory, verificationStatus: 'verified', credentialsComplete: true, organisationVerified: true, paused: false });

class SyntheticConsentRepository implements HealthContextAuthorizationRepository {
  constructor(private readonly status: HealthContextAuthorization['status'] = 'active') {}
  async getAuthorization(accountId: string, requestedPerson: PersonId, actorType: HealthContextAuthorization['actorType'], actorId: string, purpose: HealthContextPurpose): Promise<HealthContextAuthorization | null> {
    return { accountId, personId: requestedPerson, actorType, actorId, purpose, relationship: 'synthetic-self', status: this.status, expiresAt: null };
  }
}
class SyntheticSourceResolver implements ReferralSourceResolver {
  constructor(private readonly sourceEligibility: ProviderEligibility = eligibility('DOCTOR')) {}
  async resolve(accountId: string) {
    return accountId === source.accountId ? { accountId, providerId: 'provider-a', eligibility: this.sourceEligibility } : null;
  }
}
class SyntheticTargetResolver implements ReferralTargetResolver {
  constructor(private readonly targetEligibility: ProviderEligibility = eligibility('DIAGNOSTIC_LAB')) {}
  async resolve(category: ProviderType) {
    return { accountId: target.accountId, providerId: 'provider-b', eligibility: { ...this.targetEligibility, providerCategory: category } };
  }
}
class SyntheticCareNetwork implements CareNetworkRequestPort {
  routed: ServiceRequest[] = [];
  responses: ServiceRequest[] = [];
  async route({ request }: { request: ServiceRequest }) { this.routed.push(request); }
  async respond({ request }: { request: ServiceRequest }) { this.responses.push(request); }
}
class SyntheticProjection implements JourneyProjectionPort {
  events: string[] = [];
  async project(input: { state: string }) { this.events.push(input.state); }
}

function createJourney(options: { consent?: HealthContextAuthorization['status']; sourceEligibility?: ProviderEligibility; targetEligibility?: ProviderEligibility } = {}) {
  const network = new SyntheticCareNetwork();
  const projection = new SyntheticProjection();
  return {
    network, projection,
    journey: new ProviderReferralJourney(
      new ServiceRequestContractEngine(() => new Date('2026-10-16T00:00:00.000Z')),
      new HealthContextConsentAuthority(new SyntheticConsentRepository(options.consent)),
      new SyntheticSourceResolver(options.sourceEligibility),
      new SyntheticTargetResolver(options.targetEligibility),
      network, projection, () => new Date('2026-10-16T00:00:00.000Z')
    ),
  };
}
function referral(targetCategory: ProviderType = 'DIAGNOSTIC_LAB') {
  return { id: randomUUID(), idempotencyKey: randomUUID(), personId, purpose: 'care_coordination' as const, targetCategory, serviceDescriptor: 'synthetic minimum-necessary partner service', journeyId: randomUUID(), channel: 'provider_workspace' as const };
}
async function expectCode(action: () => unknown | Promise<unknown>, code: string) {
  try { await action(); } catch (error) { expect(error).toMatchObject({ code }); return; }
  throw new Error(`Expected ${code}`);
}

beforeAll(async () => {
  fixture = await createOperationalDatabase();
  for (const actor of [sourceIds, targetIds, outsiderIds]) await fixture.sql().query('insert into auth.users values($1,$2,now())', [actor.user, `910000${Math.floor(Math.random() * 999999)}`]);
  await fixture.sql().query('insert into accounts(id,owner_user_id) values($1,$2),($3,$4),($5,$6)', [sourceIds.account, sourceIds.user, targetIds.account, targetIds.user, outsiderIds.account, outsiderIds.user]);
  await fixture.sql().query("insert into profiles values($1,$2,'owner'),($3,$4,'owner'),($5,$6,'owner')", [sourceIds.user, sourceIds.account, targetIds.user, targetIds.account, outsiderIds.user, outsiderIds.account]);
  source = await authorizeAccountAccess(fixture.db, { userId: sourceIds.user, requestedAccountId: sourceIds.account });
  target = await authorizeAccountAccess(fixture.db, { userId: targetIds.user, requestedAccountId: targetIds.account });
  outsider = await authorizeAccountAccess(fixture.db, { userId: outsiderIds.user, requestedAccountId: outsiderIds.account });
}, 30000);
afterAll(async () => fixture?.close());

describe('J2 provider referral composition', () => {
  it('uses separate Provider A and Provider B tenant contexts for Doctor to Laboratory', async () => {
    const { journey, network } = createJourney();
    const submitted = await journey.submit(source, referral());
    expect(submitted).toMatchObject({ state: 'SUBMITTED', seekerAccountId: source.accountId, targetAccountId: target.accountId, providerCategory: 'DIAGNOSTIC_LAB' });
    expect(network.routed).toHaveLength(1);
  });
  it('supports a second explicitly allowlisted Clinic to Hospital route', async () => {
    const { journey } = createJourney({ sourceEligibility: eligibility('CLINIC'), targetEligibility: eligibility('HOSPITAL') });
    expect((await journey.submit(source, referral('HOSPITAL'))).state).toBe('SUBMITTED');
  });
  it('denies unsupported category routes and wrong source actor', async () => {
    await expectCode(() => createJourney().journey.submit(source, referral('PHARMACY')), 'route_denied');
    await expectCode(() => createJourney().journey.submit(outsider, referral()), 'provider_ineligible');
  });
  it('denies unverified, paused and suspended source or target providers', async () => {
    await expectCode(() => createJourney({ sourceEligibility: { ...eligibility('DOCTOR'), verificationStatus: 'pending_review' } }).journey.submit(source, referral()), 'provider_ineligible');
    await expectCode(() => createJourney({ targetEligibility: { ...eligibility('DIAGNOSTIC_LAB'), paused: true } }).journey.submit(source, referral()), 'provider_ineligible');
    await expectCode(() => createJourney({ targetEligibility: { ...eligibility('DIAGNOSTIC_LAB'), verificationStatus: 'suspended' } }).journey.submit(source, referral()), 'provider_ineligible');
  });
  it('denies missing or withdrawn consent through the Health Context boundary', async () => {
    await expectCode(() => createJourney({ consent: 'revoked' }).journey.submit(source, referral()), 'consent_denied');
    await expectCode(() => createJourney({ consent: 'expired' }).journey.submit(source, referral()), 'consent_denied');
  });
  it('allows only Provider B to acknowledge and accept, returning status only to Provider A', async () => {
    const { journey, network, projection } = createJourney();
    const submitted = await journey.submit(source, referral());
    await expectCode(() => journey.respond(outsider, submitted.id, submitted.version, 'ACKNOWLEDGED'), 'forbidden');
    const acknowledged = await journey.respond(target, submitted.id, submitted.version, 'ACKNOWLEDGED');
    const accepted = await journey.respond(target, acknowledged.id, acknowledged.version, 'ACCEPTED');
    expect(journey.getSourceStatus(source, accepted.id)).toMatchObject({ state: 'ACCEPTED', journeyState: 'SERVICE_SELECTED' });
    await expectCode(() => journey.getSourceStatus(outsider, accepted.id), 'forbidden');
    expect(network.responses).toHaveLength(2);
    expect(projection.events).toEqual(['INTAKE', 'NEED_IDENTIFIED', 'SERVICE_SELECTED']);
  });
  it('returns a permitted decline and does not claim clinical completion', async () => {
    const { journey } = createJourney();
    const submitted = await journey.submit(source, referral());
    const declined = await journey.respond(target, submitted.id, submitted.version, 'DECLINED');
    expect(journey.getSourceStatus(source, declined.id)).toMatchObject({ state: 'DECLINED', journeyState: 'ACTION_FAILED' });
    await expectCode(() => journey.respond(target, declined.id, declined.version, 'ACCEPTED'), 'invalid_state');
  });
  it('preserves J0 idempotency, conflict and stale-version protection', async () => {
    const { journey, network } = createJourney();
    const input = referral();
    const first = await journey.submit(source, input);
    expect((await journey.submit(source, input)).id).toBe(first.id);
    expect(network.routed).toHaveLength(1);
    await expectCode(() => journey.submit(source, { ...input, serviceDescriptor: 'different synthetic purpose' }), 'idempotency_conflict');
    await expectCode(() => journey.respond(target, first.id, 99, 'ACKNOWLEDGED'), 'stale_version');
  });
  it('does not use CareCircle membership as patient authority and emits minimal audit', async () => {
    const { journey } = createJourney();
    // No CareCircle dependency is injected or consulted; consent remains required.
    const submitted = await journey.submit(source, referral());
    const audit = journey.allAudit()[0];
    expect(audit).toMatchObject({ requestId: submitted.id, correlationId: submitted.auditCorrelationId, state: 'SUBMITTED', action: 'submitted' });
    expect(JSON.stringify(audit)).not.toContain('synthetic minimum-necessary partner service');
    expect(JSON.stringify(audit)).not.toContain(personId);
  });
  it('denies anonymous/forged actors and unknown records', async () => {
    const { journey } = createJourney();
    await expectCode(() => journey.submit(null, referral()), 'unauthenticated');
    await expectCode(() => journey.submit({ accountId: source.accountId, userId: source.userId, role: 'owner' }, referral()), 'unauthenticated');
    await expectCode(() => journey.getSourceStatus(source, randomUUID()), 'unknown_referral');
  });
});
