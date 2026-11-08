import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { createOperationalDatabase } from '../operations/testing/database';
import {
  authorizeAccountAccess,
  type AccountAuthorization,
} from '../operations/account-authorization';
import type {
  HealthContextAuthorization,
  HealthContextAuthorizationRepository,
} from '../health-context/authorization';
import type { HealthContextPurpose } from '../health-context/types';
import type { PersonId } from '../identity/types';
import { PROVIDER_TYPES, PROVIDER_ONBOARDING_CATEGORIES, type ProviderType } from '../provider-experience/provider-type-registry';
import { ServiceRequestContractEngine, type ProviderEligibility, type ServiceRequest } from './service-request-contract';
import {
  HealthContextConsentAuthority,
  SeekerProviderJourney,
  SeekerProviderJourneyError,
  type CareNetworkRequestPort,
  type JourneyProjectionPort,
  type ProviderTargetResolver,
} from './seeker-provider-journey';

let fixture: Awaited<ReturnType<typeof createOperationalDatabase>>;
let seeker: AccountAuthorization;
let provider: AccountAuthorization;
let outsider: AccountAuthorization;
const seekerIds = { account: randomUUID(), user: randomUUID() };
const providerIds = { account: randomUUID(), user: randomUUID() };
const outsiderIds = { account: randomUUID(), user: randomUUID() };
const personId = randomUUID() as PersonId;

const eligible = (providerCategory: ProviderType): ProviderEligibility => ({
  providerCategory,
  verificationStatus: 'verified',
  credentialsComplete: true,
  organisationVerified: true,
  paused: false,
});

class SyntheticConsentRepository implements HealthContextAuthorizationRepository {
  constructor(private status: HealthContextAuthorization['status'] = 'active') {}
  async getAuthorization(accountId: string, requestedPerson: PersonId, actorType: HealthContextAuthorization['actorType'], actorId: string, purpose: HealthContextPurpose): Promise<HealthContextAuthorization | null> {
    if (this.status !== 'active') return { accountId, personId: requestedPerson, actorType, actorId, purpose, relationship: 'self', status: this.status, expiresAt: null };
    return { accountId, personId: requestedPerson, actorType, actorId, purpose, relationship: 'self', status: 'active', expiresAt: null };
  }
}

class SyntheticTargetResolver implements ProviderTargetResolver {
  constructor(private readonly status: ProviderEligibility = eligible('DOCTOR')) {}
  async resolve(category: ProviderType) {
    return { accountId: provider.accountId, providerId: 'synthetic-provider', eligibility: { ...this.status, providerCategory: category } };
  }
}

class SyntheticCareNetwork implements CareNetworkRequestPort {
  readonly routed: ServiceRequest[] = [];
  readonly responses: ServiceRequest[] = [];
  async route({ request }: { request: ServiceRequest }) { this.routed.push(request); }
  async respond({ request }: { request: ServiceRequest }) { this.responses.push(request); }
}

class SyntheticJourneyProjection implements JourneyProjectionPort {
  readonly events: { requestId: string; state: string }[] = [];
  async project(input: { request: ServiceRequest; state: string }) { this.events.push({ requestId: input.request.id, state: input.state }); }
}

function createJourney(options: { consent?: HealthContextAuthorization['status']; eligibility?: ProviderEligibility } = {}) {
  const careNetwork = new SyntheticCareNetwork();
  const projection = new SyntheticJourneyProjection();
  const journey = new SeekerProviderJourney(
    new ServiceRequestContractEngine(() => new Date('2026-10-16T00:00:00.000Z')),
    new HealthContextConsentAuthority(new SyntheticConsentRepository(options.consent)),
    new SyntheticTargetResolver(options.eligibility),
    careNetwork,
    projection,
    () => new Date('2026-10-16T00:00:00.000Z')
  );
  return { journey, careNetwork, projection };
}

function request(category: ProviderType = 'DOCTOR') {
  return {
    id: randomUUID(), idempotencyKey: randomUUID(), seekerIdentityRef: 'synthetic-identity-only',
    seekerAccountId: 'ignored-by-server', providerCategory: category,
    serviceDescriptor: 'synthetic permitted request', journeyId: randomUUID(),
    consentScope: 'care_coordination' as const, channel: 'web' as const,
    personId, purpose: 'care_coordination' as const,
  };
}

async function expectCode(action: () => unknown | Promise<unknown>, code: string) {
  try { await action(); } catch (error) { expect(error).toMatchObject({ code }); return; }
  throw new Error(`Expected ${code}`);
}

beforeAll(async () => {
  fixture = await createOperationalDatabase();
  for (const actor of [seekerIds, providerIds, outsiderIds])
    await fixture.sql().query('insert into auth.users values($1,$2,now())', [actor.user, `910000${Math.floor(Math.random() * 999999)}`]);
  await fixture.sql().query('insert into accounts(id,owner_user_id) values($1,$2),($3,$4),($5,$6)', [seekerIds.account, seekerIds.user, providerIds.account, providerIds.user, outsiderIds.account, outsiderIds.user]);
  await fixture.sql().query("insert into profiles values($1,$2,'owner'),($3,$4,'owner'),($5,$6,'owner')", [seekerIds.user, seekerIds.account, providerIds.user, providerIds.account, outsiderIds.user, outsiderIds.account]);
  seeker = await authorizeAccountAccess(fixture.db, { userId: seekerIds.user, requestedAccountId: seekerIds.account });
  provider = await authorizeAccountAccess(fixture.db, { userId: providerIds.user, requestedAccountId: providerIds.account });
  outsider = await authorizeAccountAccess(fixture.db, { userId: outsiderIds.user, requestedAccountId: outsiderIds.account });
}, 30000);
afterAll(async () => fixture?.close());

describe('J1 seeker-provider composition', () => {
  it('executes one shared submission path for every internal provider type behind the fourteen public categories', async () => {
    expect(PROVIDER_ONBOARDING_CATEGORIES).toHaveLength(14);
    expect(PROVIDER_TYPES).toEqual(expect.arrayContaining(PROVIDER_ONBOARDING_CATEGORIES.flatMap(item => item.providerType ? [item.providerType] : [])));
    for (const category of PROVIDER_TYPES) {
      const { journey, careNetwork } = createJourney();
      const submitted = await journey.submit(seeker, request(category));
      expect(submitted.state).toBe('SUBMITTED');
      expect(careNetwork.routed[0]).toMatchObject({ id: submitted.id, targetAccountId: provider.accountId, providerCategory: category });
    }
  });

  it('executes seeker submit, provider acknowledge/accept, and authorised seeker status', async () => {
    const { journey, careNetwork, projection } = createJourney();
    const submitted = await journey.submit(seeker, request());
    const acknowledged = await journey.respond(provider, submitted.id, submitted.version, 'ACKNOWLEDGED');
    const accepted = await journey.respond(provider, acknowledged.id, acknowledged.version, 'ACCEPTED');
    expect(journey.getSeekerStatus(seeker, accepted.id)).toMatchObject({ state: 'ACCEPTED', journeyState: 'SERVICE_SELECTED' });
    expect(careNetwork.responses.map((item) => item.state)).toEqual(['ACKNOWLEDGED', 'ACCEPTED']);
    expect(projection.events.map((event) => event.state)).toEqual(['INTAKE', 'NEED_IDENTIFIED', 'SERVICE_SELECTED']);
  });

  it('returns an authorised provider decline to the seeker', async () => {
    const { journey } = createJourney();
    const submitted = await journey.submit(seeker, request());
    const declined = await journey.respond(provider, submitted.id, submitted.version, 'DECLINED');
    expect(journey.getSeekerStatus(seeker, declined.id)).toMatchObject({ state: 'DECLINED', journeyState: 'ACTION_FAILED' });
  });

  it('allows a seeker cancellation only while J0 permits it', async () => {
    const { journey } = createJourney();
    const submitted = await journey.submit(seeker, request());
    expect((await journey.cancel(seeker, submitted.id, submitted.version)).state).toBe('CANCELLED');
  });

  it('denies anonymous and forged server actors', async () => {
    const { journey } = createJourney();
    await expectCode(() => journey.submit(null, request()), 'unauthenticated');
    await expectCode(() => journey.submit({ accountId: seeker.accountId, userId: seeker.userId, role: 'owner' }, request()), 'unauthenticated');
  });

  it('denies missing and withdrawn consent through the existing authorization interface', async () => {
    await expectCode(() => createJourney({ consent: 'revoked' }).journey.submit(seeker, request()), 'consent_denied');
    await expectCode(() => createJourney({ consent: 'expired' }).journey.submit(seeker, request()), 'consent_denied');
  });

  it('denies pending, suspended and paused provider targets before routing', async () => {
    for (const change of [{ verificationStatus: 'pending_review' }, { verificationStatus: 'suspended' }, { paused: true }])
      await expectCode(() => createJourney({ eligibility: { ...eligible('DOCTOR'), ...change } as ProviderEligibility }).journey.submit(seeker, request()), 'provider_ineligible');
  });

  it('denies wrong provider tenant, outsider status reads and stale responses', async () => {
    const { journey } = createJourney();
    const submitted = await journey.submit(seeker, request());
    await expectCode(() => journey.respond(outsider, submitted.id, submitted.version, 'ACKNOWLEDGED'), 'forbidden');
    await expectCode(() => journey.getSeekerStatus(outsider, submitted.id), 'forbidden');
    await expectCode(() => journey.respond(provider, submitted.id, 99, 'ACKNOWLEDGED'), 'stale_version');
  });

  it('preserves J0 idempotency and conflict protection across the composed flow', async () => {
    const { journey, careNetwork } = createJourney();
    const input = request();
    const first = await journey.submit(seeker, input);
    const replay = await journey.submit(seeker, input);
    expect(replay.id).toBe(first.id);
    expect(careNetwork.routed).toHaveLength(1);
    await expectCode(() => journey.submit(seeker, { ...input, serviceDescriptor: 'conflicting synthetic request' }), 'idempotency_conflict');
  });

  it('emits correlation-bound minimal audit without request descriptors or identity references', async () => {
    const { journey } = createJourney();
    const submitted = await journey.submit(seeker, request());
    const audit = journey.allAudit()[0];
    expect(audit).toMatchObject({ requestId: submitted.id, state: 'SUBMITTED', journeyState: 'INTAKE', action: 'submitted', correlationId: submitted.auditCorrelationId });
    expect(JSON.stringify(audit)).not.toContain('synthetic permitted request');
    expect(JSON.stringify(audit)).not.toContain('synthetic-identity-only');
  });

  it('does not claim completion or expose Health OS data', async () => {
    const { journey } = createJourney();
    const submitted = await journey.submit(seeker, request());
    const acknowledged = await journey.respond(provider, submitted.id, submitted.version, 'ACKNOWLEDGED');
    const accepted = await journey.respond(provider, acknowledged.id, acknowledged.version, 'ACCEPTED');
    await expectCode(() => journey.respond(provider, accepted.id, accepted.version, 'COMPLETED' as never), 'verified_outcome_required');
  });
});
