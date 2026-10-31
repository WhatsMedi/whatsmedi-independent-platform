import { randomUUID } from 'node:crypto';
import { hasMinRole } from '@/lib/auth/roles';
import {
  isAccountAuthorization,
  type AccountAuthorization,
} from '../operations/account-authorization';
import { isProviderEligible, type ProviderEligibility } from '../carenetwork/service-request-contract';
import type { CommandPrincipal, GovernedCommandCapability } from './governed-whatsapp-command-bridge';

const safeCapabilities: readonly GovernedCommandCapability[] = [
  'SEEKER_REQUEST_STATUS',
  'SEEKER_EPISODE_STATUS',
  'SEEKER_CANCEL_REQUEST',
  'SEEKER_FOLLOW_UP_DECISION',
  'SEEKER_REQUEST_SERVICE',
];

export type EnrolmentRequest = Readonly<{
  accountId: string;
  subjectKind: 'seeker' | 'provider';
  capabilities: readonly GovernedCommandCapability[];
  expiresAt: Date;
  correlationId: string;
  providerEligibility?: ProviderEligibility;
}>;

export type NumberControlChallenge = Readonly<{
  id: string;
  expiresAt: Date;
}>;

/** A trusted server-side verifier owns the sender reference and proof. */
export interface NumberControlVerifier {
  createChallenge(input: Readonly<{
    enrolmentId: string;
    accountId: string;
    userId: string;
    correlationId: string;
  }>): Promise<NumberControlChallenge>;
  verifyChallenge(input: Readonly<{
    challengeId: string;
    enrolmentId: string;
    proof: unknown;
  }>): Promise<
    | Readonly<{ outcome: 'verified'; senderRef: string }>
    | Readonly<{ outcome: 'invalid' | 'expired' | 'replayed' }>
  >;
}

export interface PrincipalBindingLookup {
  findActiveBySender(senderRef: string): Promise<Pick<CommandPrincipal, 'id' | 'accountId'> | null>;
}

export interface EnrolmentAuditPort {
  record(event: Readonly<{
    action: 'requested' | 'number_control_verified' | 'reviewed' | 'revocation_prepared';
    enrolmentId: string;
    accountId: string;
    actorUserId: string;
    correlationId: string;
    decision: 'allowed' | 'denied';
    reason: string | null;
  }>): Promise<void>;
}

export type PreparedPrincipalBinding = Readonly<{
  principal: Omit<CommandPrincipal, 'id'>;
  persistence: 'AUTHORISED_SERVER_PERSISTENCE_REQUIRED';
  enrolmentId: string;
}>;

export type EnrolmentResult = Readonly<{
  state: 'NUMBER_CONTROL_PENDING' | 'REVIEW_PENDING' | 'APPROVED_PREPARED' | 'DENIED';
  enrolmentId: string;
  reason: string | null;
  challenge?: NumberControlChallenge;
  prepared?: PreparedPrincipalBinding;
}>;

type Case = {
  id: string;
  requester: AccountAuthorization;
  request: EnrolmentRequest;
  challenge: NumberControlChallenge;
  senderRef: string | null;
  numberVerified: boolean;
  terminal: boolean;
};

/**
 * Offline domain contract only. It creates no phone match, CRM match, OTP,
 * WhatsApp transport, or database row. A future server implementation must
 * persist its prepared binding with the Task 33 migration atomically.
 */
export class WhatsAppCommandPrincipalEnrolment {
  private readonly cases = new Map<string, Case>();

  constructor(
    private readonly verifier: NumberControlVerifier,
    private readonly bindings: PrincipalBindingLookup,
    private readonly audit: EnrolmentAuditPort,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async request(actor: unknown, input: EnrolmentRequest): Promise<EnrolmentResult> {
    if (!isAccountAuthorization(actor)) return this.denied('untrusted_actor');
    const validation = this.validateRequest(actor, input);
    if (validation) return this.denied(validation);
    const id = randomUUID();
    const challenge = await this.verifier.createChallenge({
      enrolmentId: id, accountId: actor.accountId, userId: actor.userId, correlationId: input.correlationId,
    });
    if (!validChallenge(challenge, this.now())) return this.denied('invalid_challenge');
    const enrolment: Case = { id, requester: actor, request: input, challenge, senderRef: null, numberVerified: false, terminal: false };
    this.cases.set(id, enrolment);
    await this.record(enrolment, actor, 'requested', 'allowed', null);
    return { state: 'NUMBER_CONTROL_PENDING', enrolmentId: id, reason: null, challenge };
  }

  async verifyNumberControl(actor: unknown, enrolmentId: string, proof: unknown): Promise<EnrolmentResult> {
    const enrolment = this.ownedCase(actor, enrolmentId);
    if (!enrolment) return this.denied('enrolment_access_denied', enrolmentId);
    if (enrolment.terminal || enrolment.numberVerified) return this.denied('challenge_replayed', enrolmentId);
    if (enrolment.challenge.expiresAt.getTime() <= this.now().getTime()) return this.denied('challenge_expired', enrolmentId);
    const verified = await this.verifier.verifyChallenge({ challengeId: enrolment.challenge.id, enrolmentId, proof });
    if (verified.outcome !== 'verified' || !nonEmpty(verified.senderRef))
      return this.denied(`challenge_${verified.outcome}`, enrolmentId);
    const existing = await this.bindings.findActiveBySender(verified.senderRef);
    if (existing) return this.denied('binding_conflict', enrolmentId);
    enrolment.numberVerified = true;
    enrolment.senderRef = verified.senderRef;
    await this.record(enrolment, enrolment.requester, 'number_control_verified', 'allowed', null);
    return { state: 'REVIEW_PENDING', enrolmentId, reason: null };
  }

  async review(actor: unknown, enrolmentId: string, decision: 'approve' | 'deny', reason: string): Promise<EnrolmentResult> {
    const enrolment = this.cases.get(enrolmentId);
    if (!enrolment || !isAccountAuthorization(actor) || actor.accountId !== enrolment.request.accountId)
      return this.denied('reviewer_access_denied', enrolmentId);
    if (!hasMinRole(actor.role, 'admin')) return this.denied('reviewer_role_required', enrolmentId);
    if (actor.userId === enrolment.requester.userId) return this.denied('reviewer_self_approval_denied', enrolmentId);
    if (enrolment.terminal || !enrolment.numberVerified || !enrolment.senderRef)
      return this.denied('independent_number_control_required', enrolmentId);
    const revalidated = this.validateRequest(enrolment.requester, enrolment.request);
    if (revalidated) return this.denied(revalidated, enrolmentId);
    if (!nonEmpty(reason)) return this.denied('review_reason_required', enrolmentId);
    if (decision === 'deny') {
      enrolment.terminal = true;
      await this.record(enrolment, actor, 'reviewed', 'denied', 'reviewer_denied');
      return { state: 'DENIED', enrolmentId, reason: 'reviewer_denied' };
    }
    const conflict = await this.bindings.findActiveBySender(enrolment.senderRef);
    if (conflict) return this.denied('binding_conflict', enrolmentId);
    enrolment.terminal = true;
    const prepared: PreparedPrincipalBinding = {
      enrolmentId,
      persistence: 'AUTHORISED_SERVER_PERSISTENCE_REQUIRED',
      principal: {
        senderRef: enrolment.senderRef,
        accountId: enrolment.request.accountId,
        userId: enrolment.requester.userId,
        tenantScope: `account:${enrolment.request.accountId}`,
        purpose: 'governed_healthcare_commands',
        capabilities: [...enrolment.request.capabilities],
        enrolmentApprovalRef: `review:${enrolmentId}`,
        policyVersion: 'v1',
        auditReference: `audit:${enrolment.request.correlationId}`,
        expiresAt: enrolment.request.expiresAt,
        revokedAt: null,
      },
    };
    await this.record(enrolment, actor, 'reviewed', 'allowed', null);
    return { state: 'APPROVED_PREPARED', enrolmentId, reason: null, prepared };
  }

  /** Creates a revocation command for the future authorised persistence path. */
  async prepareRevocation(actor: unknown, principal: CommandPrincipal, correlationId: string): Promise<EnrolmentResult> {
    if (!isAccountAuthorization(actor) || actor.accountId !== principal.accountId || !hasMinRole(actor.role, 'admin'))
      return this.denied('revocation_access_denied');
    if (principal.revokedAt || principal.expiresAt.getTime() <= this.now().getTime())
      return this.denied('principal_not_active');
    await this.audit.record({ action: 'revocation_prepared', enrolmentId: principal.id, accountId: principal.accountId, actorUserId: actor.userId, correlationId, decision: 'allowed', reason: null });
    return { state: 'APPROVED_PREPARED', enrolmentId: principal.id, reason: null };
  }

  private validateRequest(actor: AccountAuthorization, input: EnrolmentRequest): string | null {
    if (input.accountId !== actor.accountId) return 'cross_tenant_denied';
    if (!hasMinRole(actor.role, 'agent')) return 'membership_role_required';
    if (!nonEmpty(input.correlationId) || input.expiresAt.getTime() <= this.now().getTime() || input.expiresAt.getTime() > this.now().getTime() + 31 * 86400_000)
      return 'invalid_expiry_or_correlation';
    if (!Array.isArray(input.capabilities) || input.capabilities.length === 0 || input.capabilities.length > 3 || new Set(input.capabilities).size !== input.capabilities.length || input.capabilities.some((value) => !safeCapabilities.includes(value)))
      return 'capability_denied';
    if (input.subjectKind === 'provider' && (!input.providerEligibility || !isProviderEligible(input.providerEligibility)))
      return 'provider_not_eligible';
    return null;
  }

  private ownedCase(actor: unknown, enrolmentId: string): Case | null {
    const enrolment = this.cases.get(enrolmentId);
    if (!enrolment || !isAccountAuthorization(actor) || actor.userId !== enrolment.requester.userId || actor.accountId !== enrolment.request.accountId)
      return null;
    return enrolment;
  }

  private async record(enrolment: Case, actor: AccountAuthorization, action: Parameters<EnrolmentAuditPort['record']>[0]['action'], decision: 'allowed' | 'denied', reason: string | null) {
    await this.audit.record({ action, enrolmentId: enrolment.id, accountId: enrolment.request.accountId, actorUserId: actor.userId, correlationId: enrolment.request.correlationId, decision, reason });
  }

  private denied(reason: string, enrolmentId = 'unavailable'): EnrolmentResult {
    return { state: 'DENIED', enrolmentId, reason };
  }
}

function validChallenge(value: NumberControlChallenge, now: Date): boolean {
  return nonEmpty(value?.id) && value.expiresAt instanceof Date && value.expiresAt.getTime() > now.getTime();
}
function nonEmpty(value: unknown): value is string { return typeof value === 'string' && value.trim().length > 0; }
