import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { createOperationalDatabase } from '../operations/testing/database';
import {
  authorizeAccountAccess,
  type AccountAuthorization,
} from '../operations/account-authorization';
import { PROVIDER_TYPES, PROVIDER_ONBOARDING_CATEGORIES } from '../provider-experience/provider-type-registry';
import {
  ServiceRequestContractEngine,
  ServiceRequestContractError,
  canRequestTransition,
  isProviderEligible,
  requestStateJourneyState,
  type ProviderEligibility,
} from './service-request-contract';

let fixture: Awaited<ReturnType<typeof createOperationalDatabase>>;
let seeker: AccountAuthorization;
let provider: AccountAuthorization;
let outsider: AccountAuthorization;
const seekerIds = { account: randomUUID(), user: randomUUID() };
const providerIds = { account: randomUUID(), user: randomUUID() };
const outsiderIds = { account: randomUUID(), user: randomUUID() };
let tick = 0;
let engine: ServiceRequestContractEngine;

const eligibility = (providerCategory = 'DOCTOR'): ProviderEligibility => ({
  providerCategory: providerCategory as ProviderEligibility['providerCategory'],
  verificationStatus: 'verified',
  credentialsComplete: true,
  organisationVerified: true,
  paused: false,
});

function draft(overrides: Record<string, unknown> = {}) {
  return {
    id: randomUUID(),
    idempotencyKey: randomUUID(),
    seekerIdentityRef: 'synthetic-seeker-ref',
    seekerAccountId: seeker.accountId,
    targetAccountId: provider.accountId,
    providerCategory: 'DOCTOR' as const,
    serviceDescriptor: 'synthetic routine consultation request',
    journeyId: randomUUID(),
    consentReference: 'synthetic-consent-ref',
    consentScope: 'care_coordination' as const,
    channel: 'web' as const,
    ...overrides,
  };
}

async function expectCode(action: () => unknown | Promise<unknown>, code: ServiceRequestContractError['code']) {
  try {
    await action();
  } catch (error) {
    expect(error).toMatchObject({ code });
    return;
  }
  throw new Error(`Expected ${code} rejection`);
}

beforeAll(async () => {
  fixture = await createOperationalDatabase();
  for (const actor of [seekerIds, providerIds, outsiderIds])
    await fixture.sql().query('insert into auth.users values($1,$2,now())', [actor.user, `910000${Math.floor(Math.random() * 999999)}`]);
  await fixture.sql().query(
    'insert into accounts(id,owner_user_id) values($1,$2),($3,$4),($5,$6)',
    [seekerIds.account, seekerIds.user, providerIds.account, providerIds.user, outsiderIds.account, outsiderIds.user]
  );
  await fixture.sql().query(
    "insert into profiles values($1,$2,'owner'),($3,$4,'owner'),($5,$6,'owner')",
    [seekerIds.user, seekerIds.account, providerIds.user, providerIds.account, outsiderIds.user, outsiderIds.account]
  );
  seeker = await authorizeAccountAccess(fixture.db, { userId: seekerIds.user, requestedAccountId: seekerIds.account });
  provider = await authorizeAccountAccess(fixture.db, { userId: providerIds.user, requestedAccountId: providerIds.account });
  outsider = await authorizeAccountAccess(fixture.db, { userId: outsiderIds.user, requestedAccountId: outsiderIds.account });
}, 30000);

afterAll(async () => fixture?.close());

beforeAll(() => {
  engine = new ServiceRequestContractEngine(() => new Date(Date.UTC(2026, 9, 16, 0, 0, tick++)));
});

describe('universal service-request contract', () => {
  it('validates every registry category and rejects unknown categories', () => {
    expect(PROVIDER_ONBOARDING_CATEGORIES).toHaveLength(14);
    expect(PROVIDER_TYPES).toEqual(expect.arrayContaining(PROVIDER_ONBOARDING_CATEGORIES.flatMap(item => item.providerType ? [item.providerType] : [])));
    for (const category of PROVIDER_TYPES)
      expect(isProviderEligible(eligibility(category))).toBe(true);
    expect(isProviderEligible(eligibility('UNSUPPORTED'))).toBe(false);
  });

  it('requires an authoritative server actor, not a forged role object', async () => {
    await expectCode(() => engine.createDraft({ accountId: seeker.accountId, userId: seeker.userId, role: 'owner' }, draft(), eligibility()), 'unauthenticated');
  });

  it('requires seeker account authority and an independent provider target', async () => {
    await expectCode(() => engine.createDraft(provider, draft(), eligibility()), 'forbidden');
    await expectCode(() => engine.createDraft(seeker, draft({ targetAccountId: seeker.accountId }), eligibility()), 'forbidden');
  });

  it('rejects missing consent and category mismatches at the contract boundary', async () => {
    await expectCode(() => engine.createDraft(seeker, draft({ consentReference: '' }), eligibility()), 'invalid_request');
    await expectCode(() => engine.createDraft(seeker, draft({ providerCategory: 'PHARMACY' }), eligibility('DOCTOR')), 'invalid_request');
  });

  it('denies pending, incomplete, paused, suspended and unverified providers', async () => {
    for (const change of [
      { verificationStatus: 'pending_review' }, { credentialsComplete: false },
      { organisationVerified: false }, { paused: true }, { verificationStatus: 'suspended' },
    ]) await expectCode(() => engine.createDraft(seeker, draft(), { ...eligibility(), ...change } as ProviderEligibility), 'ineligible_provider');
  });

  it('creates a minimal draft and safely returns an identical idempotent replay', () => {
    const input = draft();
    const first = engine.createDraft(seeker, input, eligibility());
    const replay = engine.createDraft(seeker, input, eligibility());
    expect(first).toEqual(replay);
    expect(first.state).toBe('DRAFT');
    expect(first.version).toBe(1);
  });

  it('rejects conflicting reuse of an idempotency key', async () => {
    const input = draft();
    engine.createDraft(seeker, input, eligibility());
    await expectCode(() => engine.createDraft(seeker, { ...input, serviceDescriptor: 'different request' }, eligibility()), 'idempotency_conflict');
  });

  it('allows the seeker to submit and the provider to acknowledge and accept', () => {
    const request = engine.createDraft(seeker, draft(), eligibility());
    const submitted = engine.transition(seeker, request.id, 1, 'SUBMITTED');
    const acknowledged = engine.transition(provider, request.id, 2, 'ACKNOWLEDGED');
    const accepted = engine.transition(provider, request.id, 3, 'ACCEPTED');
    expect([submitted.state, acknowledged.state, accepted.state]).toEqual(['SUBMITTED', 'ACKNOWLEDGED', 'ACCEPTED']);
  });

  it('allows an authorised provider decline and a participant close', () => {
    const request = engine.createDraft(seeker, draft(), eligibility());
    const submitted = engine.transition(seeker, request.id, 1, 'SUBMITTED');
    const declined = engine.transition(provider, request.id, submitted.version, 'DECLINED');
    expect(engine.transition(seeker, request.id, declined.version, 'CLOSED').state).toBe('CLOSED');
  });

  it('denies forged provider-side, cross-tenant, and unauthorised cancellation actions', async () => {
    const request = engine.createDraft(seeker, draft(), eligibility());
    await expectCode(() => engine.transition(outsider, request.id, 1, 'SUBMITTED'), 'forbidden');
    const submitted = engine.transition(seeker, request.id, 1, 'SUBMITTED');
    await expectCode(() => engine.transition(outsider, request.id, submitted.version, 'ACKNOWLEDGED'), 'forbidden');
    await expectCode(() => engine.transition(provider, request.id, submitted.version, 'CANCELLED'), 'forbidden');
  });

  it('rejects stale versions, illegal transitions and terminal reopening', async () => {
    const request = engine.createDraft(seeker, draft(), eligibility());
    await expectCode(() => engine.transition(seeker, request.id, 1, 'ACCEPTED'), 'invalid_state');
    const submitted = engine.transition(seeker, request.id, 1, 'SUBMITTED');
    await expectCode(() => engine.transition(provider, request.id, 1, 'ACKNOWLEDGED'), 'stale_version');
    const declined = engine.transition(provider, request.id, submitted.version, 'DECLINED');
    const closed = engine.transition(seeker, request.id, declined.version, 'CLOSED');
    await expectCode(() => engine.transition(provider, request.id, closed.version, 'ACKNOWLEDGED'), 'invalid_state');
  });

  it('does not permit completion without a verified outcome contract', async () => {
    const request = engine.createDraft(seeker, draft(), eligibility());
    const submitted = engine.transition(seeker, request.id, 1, 'SUBMITTED');
    const acknowledged = engine.transition(provider, request.id, submitted.version, 'ACKNOWLEDGED');
    const accepted = engine.transition(provider, request.id, acknowledged.version, 'ACCEPTED');
    await expectCode(() => engine.transition(provider, request.id, accepted.version, 'COMPLETED'), 'verified_outcome_required');
    expect(engine.transition(provider, request.id, accepted.version, 'COMPLETED', { verifiedOutcome: true }).state).toBe('COMPLETED');
  });

  it('emits minimal audit events and maps to the canonical journey spine', () => {
    const request = engine.createDraft(seeker, draft(), eligibility());
    engine.transition(seeker, request.id, 1, 'SUBMITTED');
    const audit = engine.allAudit().at(-1)!;
    expect(audit).toMatchObject({ requestId: request.id, previousState: 'DRAFT', newState: 'SUBMITTED', permission: 'allowed', action: 'submit' });
    expect(JSON.stringify(audit)).not.toContain('synthetic routine consultation request');
    expect(requestStateJourneyState.SUBMITTED).toBe('INTAKE');
    expect(requestStateJourneyState.CLOSED).toBe('CLOSED');
    expect(canRequestTransition('DECLINED', 'COMPLETED')).toBe(false);
    expect(canRequestTransition('CLOSED', 'SUBMITTED')).toBe(false);
  });
});
