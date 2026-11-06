import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { createOperationalDatabase } from '../operations/testing/database';
import { authorizeAccountAccess, type AccountAuthorization } from '../operations/account-authorization';
import { PROVIDER_TYPES, type ProviderType } from '../provider-experience/provider-type-registry';
import { REFERRAL_ROUTE_POLICY } from './provider-referral-journey';
import {
  allProviderWorkflowPacks,
  canRecordWorkflowOutcome,
  PROVIDER_WORKFLOW_PACKS,
  resolveProviderWorkflow,
  type WorkflowResolveInput,
} from './provider-workflow-packs';

let fixture: Awaited<ReturnType<typeof createOperationalDatabase>>;
let seeker: AccountAuthorization;
let other: AccountAuthorization;
async function createActor() {
  const accountId = randomUUID(); const userId = randomUUID();
  await fixture.sql().query('insert into auth.users values($1,$2,now())', [userId, 'j4-' + randomUUID().slice(0, 8)]);
  await fixture.sql().query('insert into accounts(id,owner_user_id) values($1,$2)', [accountId, userId]);
  await fixture.sql().query('insert into profiles values($1,$2,$3)', [userId, accountId, 'owner']);
  return authorizeAccountAccess(fixture.db, { userId, requestedAccountId: accountId, minimumRole: 'agent' });
}
const serviceFor = (category: ProviderType) => PROVIDER_WORKFLOW_PACKS[category].services[0]!;
const inputFor = (category: ProviderType, overrides: Partial<WorkflowResolveInput> = {}): WorkflowResolveInput => ({
  actor: seeker, requesterAccountId: seeker.accountId, requesterRole: 'SEEKER',
  action: 'SEEKER_REQUEST',
  targetAccountId: other.accountId, targetEligibility: { providerCategory: category, verificationStatus: 'verified', credentialsComplete: true, organisationVerified: true, paused: false },
  category, serviceId: serviceFor(category).id, consentActive: true, professionalApproval: true, legalGate: true, enhancedAccess: true, ...overrides,
});
beforeAll(async () => { fixture = await createOperationalDatabase(); seeker = await createActor(); other = await createActor(); }, 30000);
afterAll(async () => fixture?.close());

describe('J4 universal provider workflow packs', () => {
  it('defines and resolves every canonical provider type', () => {
    expect(allProviderWorkflowPacks()).toHaveLength(PROVIDER_TYPES.length);
    for (const category of PROVIDER_TYPES) {
      const result = resolveProviderWorkflow(inputFor(category));
      expect(result).toMatchObject({ permitted: true, pack: { category }, service: { id: serviceFor(category).id } });
      if (result.permitted) expect(result.returnStates).toEqual(['ACKNOWLEDGED', 'ACCEPTED', 'DECLINED', 'CANCELLED']);
    }
  });
  it('keeps category functions distinct from generic appointments', () => {
    expect(PROVIDER_WORKFLOW_PACKS.PHARMACY.services[0]?.id).toBe('restricted_request_coordination');
    expect(PROVIDER_WORKFLOW_PACKS.HOSPITAL.services.map((item) => item.id)).toContain('discharge_coordination');
    expect(PROVIDER_WORKFLOW_PACKS.AMBULANCE_SERVICE.function).toContain('never emergency dispatch');
    expect(PROVIDER_WORKFLOW_PACKS.DIAGNOSTIC_LAB.services.map((item) => item.id)).toContain('approved_result_lifecycle');
    expect(PROVIDER_WORKFLOW_PACKS.OPTICAL_PRACTICE.function).toContain('never autonomous diagnosis');
    expect(PROVIDER_WORKFLOW_PACKS.SPECIALTY_CARE.function).toContain('no generic specialty grants unrestricted healthcare authority');
  });
  it('denies unknown category and service', () => {
    expect(resolveProviderWorkflow(inputFor('DOCTOR', { category: 'UNKNOWN' }))).toEqual({ permitted: false, reason: 'unknown_category' });
    expect(resolveProviderWorkflow(inputFor('DOCTOR', { serviceId: 'unknown' }))).toEqual({ permitted: false, reason: 'unknown_service' });
  });
  it('denies unauthorised actor and cross-tenant requester claims', () => {
    expect(resolveProviderWorkflow(inputFor('DOCTOR', { actor: {} }))).toEqual({ permitted: false, reason: 'unauthenticated' });
    expect(resolveProviderWorkflow(inputFor('DOCTOR', { requesterAccountId: other.accountId }))).toEqual({ permitted: false, reason: 'cross_tenant' });
    expect(resolveProviderWorkflow(inputFor('DOCTOR', { targetAccountId: seeker.accountId }))).toEqual({ permitted: false, reason: 'cross_tenant' });
  });
  it('denies unverified, incomplete, or paused providers', () => {
    for (const targetEligibility of [
      { ...inputFor('CLINIC').targetEligibility, verificationStatus: 'pending_review' as const },
      { ...inputFor('CLINIC').targetEligibility, credentialsComplete: false },
      { ...inputFor('CLINIC').targetEligibility, paused: true },
    ]) expect(resolveProviderWorkflow(inputFor('CLINIC', { targetEligibility }))).toEqual({ permitted: false, reason: 'provider_ineligible' });
  });
  it('requires consent and professional approval before a permitted workflow', () => {
    expect(resolveProviderWorkflow(inputFor('DOCTOR', { consentActive: false }))).toEqual({ permitted: false, reason: 'consent_required' });
    expect(resolveProviderWorkflow(inputFor('DOCTOR', { professionalApproval: false }))).toEqual({ permitted: false, reason: 'professional_approval_required' });
  });
  it('keeps pharmacy requests gated by pharmacist and legal approval', () => {
    expect(resolveProviderWorkflow(inputFor('PHARMACY', { legalGate: false }))).toEqual({ permitted: false, reason: 'legal_gate_required' });
    const permitted = resolveProviderWorkflow(inputFor('PHARMACY'));
    expect(canRecordWorkflowOutcome(permitted, { professionalVerified: true, legalVerified: false, enhancedAccessVerified: true })).toBe(false);
    expect(canRecordWorkflowOutcome(permitted, { professionalVerified: true, legalVerified: true, enhancedAccessVerified: true })).toBe(true);
  });
  it('requires enhanced access for mental-health workflows', () => {
    expect(resolveProviderWorkflow(inputFor('MENTAL_HEALTH_PROFESSIONAL', { enhancedAccess: false }))).toEqual({ permitted: false, reason: 'enhanced_access_required' });
  });
  it('does not convert acceptance into a verified outcome', () => {
    const permitted = resolveProviderWorkflow(inputFor('DIAGNOSTIC_LAB'));
    expect(canRecordWorkflowOutcome(permitted, { professionalVerified: false, legalVerified: true, enhancedAccessVerified: true })).toBe(false);
    expect(canRecordWorkflowOutcome(permitted, { professionalVerified: true, legalVerified: true, enhancedAccessVerified: true })).toBe(true);
  });
  it('allows only existing deny-by-default provider referral pairs', () => {
    const allowed = resolveProviderWorkflow(inputFor('DIAGNOSTIC_LAB', { actor: other, requesterAccountId: other.accountId, targetAccountId: seeker.accountId, requesterRole: 'PROVIDER', action: 'PROVIDER_REFERRAL', sourceProviderCategory: 'DOCTOR' }));
    expect(allowed).toMatchObject({ permitted: true });
    expect(resolveProviderWorkflow(inputFor('PHARMACY', { actor: other, requesterAccountId: other.accountId, targetAccountId: seeker.accountId, requesterRole: 'PROVIDER', action: 'PROVIDER_REFERRAL', sourceProviderCategory: 'DENTIST' }))).toEqual({ permitted: false, reason: 'provider_pair_denied' });
    expect(REFERRAL_ROUTE_POLICY).not.toContainEqual(['DENTIST', 'PHARMACY']);
  });
  it('uses deny-by-default action directions and binds provider responses to the target account', () => {
    expect(resolveProviderWorkflow(inputFor('DOCTOR', { action: 'PROVIDER_REQUEST_ACK' }))).toEqual({ permitted: false, reason: 'cross_tenant' });
    expect(resolveProviderWorkflow(inputFor('DOCTOR', { actor: other, action: 'PROVIDER_REQUEST_ACK', targetAccountId: other.accountId }))).toMatchObject({ permitted: true });
    expect(resolveProviderWorkflow(inputFor('DOCTOR', { action: 'SEEKER_REQUEST', requesterRole: 'PROVIDER' }))).toEqual({ permitted: false, reason: 'wrong_requester' });
  });
  it('defines cancellation, escalation, return paths, and evidence without raw clinical data', () => {
    for (const pack of allProviderWorkflowPacks()) {
      expect(pack.cancellation.length).toBeGreaterThan(0);
      expect(pack.escalation.length).toBeGreaterThan(0);
      expect(pack.reverse).toContain('acknowledgement');
      expect(pack.services.every((item) => item.outcomeEvidence.length > 0 && item.followUp.length > 0)).toBe(true);
      expect(JSON.stringify(pack)).not.toContain('patient_record');
    }
  });
});
