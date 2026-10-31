import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { authorizeAccountAccess, type AccountAuthorization } from '../operations/account-authorization';
import { createOperationalDatabase } from '../operations/testing/database';
import type { CommandPrincipal } from './governed-whatsapp-command-bridge';
import {
  WhatsAppCommandPrincipalEnrolment,
  type EnrolmentAuditPort,
  type NumberControlVerifier,
  type PrincipalBindingLookup,
} from './whatsapp-command-principal-enrolment';

let fixture: Awaited<ReturnType<typeof createOperationalDatabase>>;
let owner: AccountAuthorization; let reviewer: AccountAuthorization; let outsider: AccountAuthorization;
const activeBindings = new Map<string, Pick<CommandPrincipal, 'id' | 'accountId'>>();
const audits: Parameters<EnrolmentAuditPort['record']>[0][] = [];

class DeterministicNumberControl implements NumberControlVerifier {
  private readonly challenges = new Map<string, { sender: string; expiresAt: Date; used: boolean }>();
  async createChallenge(input: { enrolmentId: string }) {
    const id = `fixture-challenge:${input.enrolmentId}`;
    const challenge = { sender: `wa-sender:${input.enrolmentId}`, expiresAt: new Date(Date.now() + 60_000), used: false };
    this.challenges.set(id, challenge); return { id, expiresAt: challenge.expiresAt };
  }
  async verifyChallenge(input: { challengeId: string; proof: unknown }) {
    const challenge = this.challenges.get(input.challengeId);
    if (!challenge || input.proof !== 'fixture-proof') return { outcome: 'invalid' as const };
    if (challenge.expiresAt.getTime() <= Date.now()) return { outcome: 'expired' as const };
    if (challenge.used) return { outcome: 'replayed' as const };
    challenge.used = true; return { outcome: 'verified' as const, senderRef: challenge.sender };
  }
  expire(id: string) { const challenge = this.challenges.get(id); if (challenge) challenge.expiresAt = new Date(0); }
}
const verifier = new DeterministicNumberControl();
const bindings: PrincipalBindingLookup = { async findActiveBySender(sender) { return activeBindings.get(sender) ?? null; } };
const audit: EnrolmentAuditPort = { async record(event) { audits.push(event); } };
const eligibility = (overrides = {}) => ({ providerCategory: 'DOCTOR' as const, verificationStatus: 'verified' as const, credentialsComplete: true, organisationVerified: true, paused: false, ...overrides });

async function add(role: 'owner' | 'admin' = 'owner', separateAccount = false) {
  const userId = randomUUID(), accountId = !owner || separateAccount ? randomUUID() : owner.accountId;
  await fixture.sql().query('insert into auth.users values($1,$2,now())', [userId, `fixture-${userId.slice(0, 8)}`]);
  if (!owner || separateAccount) await fixture.sql().query('insert into accounts(id,owner_user_id) values($1,$2)', [accountId, userId]);
  await fixture.sql().query('insert into profiles values($1,$2,$3)', [userId, accountId, role]);
  return authorizeAccountAccess(fixture.db, { userId, requestedAccountId: accountId, minimumRole: 'agent' });
}
function service() { return new WhatsAppCommandPrincipalEnrolment(verifier, bindings, audit); }
function request(overrides = {}) { return { accountId: owner.accountId, subjectKind: 'provider' as const, capabilities: ['SEEKER_REQUEST_STATUS'] as const, expiresAt: new Date(Date.now() + 3_600_000), correlationId: randomUUID(), providerEligibility: eligibility(), ...overrides }; }

beforeAll(async () => { fixture = await createOperationalDatabase(); owner = await add('owner'); reviewer = await add('admin'); outsider = await add('owner', true); }, 30000);
afterAll(async () => fixture?.close());

describe('reviewer-governed WhatsApp command-principal enrolment', () => {
  it('prepares a binding only after authenticated request, deterministic number-control proof, and independent review', async () => {
    const s = service(); const started = await s.request(owner, request());
    expect(started.state).toBe('NUMBER_CONTROL_PENDING');
    const verified = await s.verifyNumberControl(owner, started.enrolmentId, 'fixture-proof'); expect(verified.state).toBe('REVIEW_PENDING');
    await expect(s.review(owner, started.enrolmentId, 'approve', 'self')).resolves.toMatchObject({ state: 'DENIED', reason: 'reviewer_self_approval_denied' });
    const approved = await s.review(reviewer, started.enrolmentId, 'approve', 'independent fixture review');
    expect(approved).toMatchObject({ state: 'APPROVED_PREPARED', prepared: { persistence: 'AUTHORISED_SERVER_PERSISTENCE_REQUIRED', principal: { accountId: owner.accountId, userId: owner.userId, tenantScope: `account:${owner.accountId}`, revokedAt: null } } });
    expect(JSON.stringify({ approved, audits })).not.toContain('fixture-proof');
  });

  it('denies unauthenticated, forged viewer-shaped, cross-tenant, and excessive-capability requests while ignoring phone/CRM claims', async () => {
    const s = service();
    await expect(s.request(null, request())).resolves.toMatchObject({ reason: 'untrusted_actor' });
    await expect(s.request({ accountId: owner.accountId, userId: owner.userId, role: 'owner' }, request())).resolves.toMatchObject({ reason: 'untrusted_actor' });
    const viewerId = randomUUID(), viewerAccount = randomUUID(); await fixture.sql().query('insert into auth.users values($1,$2,now())', [viewerId, 'viewer']); await fixture.sql().query('insert into accounts(id,owner_user_id) values($1,$2)', [viewerAccount, viewerId]); await fixture.sql().query('insert into profiles values($1,$2,$3)', [viewerId, viewerAccount, 'viewer']);
    await expect(s.request({ accountId: viewerAccount, userId: viewerId, role: 'viewer' } as unknown, { ...request(), accountId: viewerAccount })).resolves.toMatchObject({ reason: 'untrusted_actor' });
    await expect(s.request(owner, request({ accountId: outsider.accountId }))).resolves.toMatchObject({ reason: 'cross_tenant_denied' });
    await expect(s.request(owner, { ...request(), phone: '+15555550123' } as unknown as ReturnType<typeof request>)).resolves.toMatchObject({ state: 'NUMBER_CONTROL_PENDING' });
    await expect(s.request(owner, { ...request(), crmContactId: 'contact-only' } as unknown as ReturnType<typeof request>)).resolves.toMatchObject({ state: 'NUMBER_CONTROL_PENDING' });
    await expect(s.request(owner, request({ capabilities: ['SEEKER_REQUEST_STATUS', 'SEEKER_EPISODE_STATUS', 'SEEKER_CANCEL_REQUEST', 'SEEKER_REQUEST_SERVICE'] }))).resolves.toMatchObject({ reason: 'capability_denied' });
  });

  it('denies invalid, expired, replayed, and non-owner challenge completion without activating a principal', async () => {
    const s = service(); const invalid = await s.request(owner, request());
    await expect(s.verifyNumberControl(owner, invalid.enrolmentId, 'wrong-proof')).resolves.toMatchObject({ reason: 'challenge_invalid' });
    const expired = await s.request(owner, request()); verifier.expire(expired.challenge!.id);
    await expect(s.verifyNumberControl(owner, expired.enrolmentId, 'fixture-proof')).resolves.toMatchObject({ reason: 'challenge_expired' });
    const replay = await s.request(owner, request()); await expect(s.verifyNumberControl(outsider, replay.enrolmentId, 'fixture-proof')).resolves.toMatchObject({ reason: 'enrolment_access_denied' });
    await s.verifyNumberControl(owner, replay.enrolmentId, 'fixture-proof'); await expect(s.verifyNumberControl(owner, replay.enrolmentId, 'fixture-proof')).resolves.toMatchObject({ reason: 'challenge_replayed' });
  });

  it('rejects unverified, suspended, withdrawn-authority and conflicting provider bindings before a prepared principal exists', async () => {
    const s = service();
    await expect(s.request(owner, request({ providerEligibility: eligibility({ verificationStatus: 'pending_review' }) }))).resolves.toMatchObject({ reason: 'provider_not_eligible' });
    await expect(s.request(owner, request({ providerEligibility: eligibility({ paused: true }) }))).resolves.toMatchObject({ reason: 'provider_not_eligible' });
    const mutable = eligibility(); const pending = await s.request(owner, request({ providerEligibility: mutable })); await s.verifyNumberControl(owner, pending.enrolmentId, 'fixture-proof'); mutable.paused = true;
    await expect(s.review(reviewer, pending.enrolmentId, 'approve', 'authority withdrawn')).resolves.toMatchObject({ reason: 'provider_not_eligible' });
    const conflict = await s.request(owner, request()); const verified = await s.verifyNumberControl(owner, conflict.enrolmentId, 'fixture-proof');
    const sender = `wa-sender:${conflict.enrolmentId}`; activeBindings.set(sender, { id: randomUUID(), accountId: owner.accountId });
    await expect(s.review(reviewer, conflict.enrolmentId, 'approve', 'conflict check')).resolves.toMatchObject({ reason: 'binding_conflict' }); activeBindings.delete(sender); expect(verified.state).toBe('REVIEW_PENDING');
  });

  it('prepares only authorised revocation and treats expired or revoked principals as unusable', async () => {
    const s = service(); const principal: CommandPrincipal = { id: randomUUID(), senderRef: 'wa-fixture-active', accountId: owner.accountId, userId: owner.userId, tenantScope: `account:${owner.accountId}`, purpose: 'governed_healthcare_commands', capabilities: ['SEEKER_REQUEST_STATUS'], enrolmentApprovalRef: 'review-fixture', policyVersion: 'v1', auditReference: 'audit-fixture', expiresAt: new Date(Date.now() + 60_000), revokedAt: null };
    await expect(s.prepareRevocation(reviewer, principal, randomUUID())).resolves.toMatchObject({ state: 'APPROVED_PREPARED' });
    await expect(s.prepareRevocation(outsider, principal, randomUUID())).resolves.toMatchObject({ reason: 'revocation_access_denied' });
    await expect(s.prepareRevocation(reviewer, { ...principal, expiresAt: new Date(0) }, randomUUID())).resolves.toMatchObject({ reason: 'principal_not_active' });
    await expect(s.prepareRevocation(reviewer, { ...principal, revokedAt: new Date() }, randomUUID())).resolves.toMatchObject({ reason: 'principal_not_active' });
  });
});
