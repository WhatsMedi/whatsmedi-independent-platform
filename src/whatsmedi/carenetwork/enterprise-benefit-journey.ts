import { randomUUID } from 'node:crypto';
import type { PersonId } from '../identity/types';
import type { AccountAuthorization } from '../operations/account-authorization';
import { isAccountAuthorization } from '../operations/account-authorization';
import type { HealthContextPurpose } from '../health-context/types';
import { HealthContextConsentAuthority } from './seeker-provider-journey';
import type { ProviderWorkflowExecutionAdapter, WorkflowExecution } from './provider-workflow-execution';
import type { WorkflowResolveInput } from './provider-workflow-packs';

export type EnterpriseEligibility = Readonly<{
  eligible: boolean;
  version: string;
  validUntil: string | null;
  administrativeStatus: 'ELIGIBLE' | 'INELIGIBLE' | 'EXPIRED';
}>;

export interface EnterpriseProgrammeAuthority {
  resolve(input: { sponsor: AccountAuthorization; programmeRef: string; beneficiaryIdentityRef: string }): Promise<EnterpriseEligibility | null>;
}

export type EnterpriseAuditEvent = Readonly<{
  correlationId: string;
  action: 'eligibility_checked' | 'coordination_requested' | 'projection_read';
  actorAccountId: string;
  sponsorAccountId: string;
  beneficiaryAccountId: string;
  programmeRef: string;
  timestamp: string;
  permission: 'allowed' | 'denied';
  reason: string | null;
}>;

export type EnterpriseBenefitRecord = Readonly<{
  id: string;
  correlationId: string;
  sponsorAccountId: string;
  programmeRef: string;
  beneficiaryIdentityRef: string;
  beneficiaryAccountId: string;
  eligibility: EnterpriseEligibility;
  consentReference: string | null;
  workflow: WorkflowExecution | null;
  createdAt: string;
  updatedAt: string;
}>;

export class EnterpriseBenefitJourneyError extends Error {
  constructor(readonly code: 'unauthenticated' | 'forbidden' | 'ineligible' | 'consent_denied' | 'invalid_input' | 'unknown_record', message: string) {
    super(message);
  }
}

/**
 * J5-A is an offline composition boundary: it never stores clinical content,
 * impersonates a beneficiary, or grants a sponsor Health OS access. Durable
 * programme authority and notifications remain injected ports for later work.
 */
export class EnterpriseBenefitJourney {
  private readonly records = new Map<string, EnterpriseBenefitRecord>();
  private readonly audit: EnterpriseAuditEvent[] = [];

  constructor(
    private readonly programmes: EnterpriseProgrammeAuthority,
    private readonly consent: HealthContextConsentAuthority,
    private readonly execution: ProviderWorkflowExecutionAdapter,
    private readonly now: () => Date = () => new Date()
  ) {}

  async checkEligibility(sponsor: unknown, input: { programmeRef: string; beneficiaryIdentityRef: string; beneficiaryAccountId: string }) {
    const actor = this.requireActor(sponsor, 'Sponsor authority required');
    this.nonEmpty(input.programmeRef, 'Programme reference');
    this.nonEmpty(input.beneficiaryIdentityRef, 'Beneficiary identity reference');
    this.nonEmpty(input.beneficiaryAccountId, 'Beneficiary account');
    if (actor.accountId === input.beneficiaryAccountId) throw new EnterpriseBenefitJourneyError('forbidden', 'Sponsor and beneficiary must be independent');
    const eligibility = await this.programmes.resolve({ sponsor: actor, programmeRef: input.programmeRef, beneficiaryIdentityRef: input.beneficiaryIdentityRef });
    if (!eligibility) throw new EnterpriseBenefitJourneyError('forbidden', 'Programme authority not established');
    this.recordAudit('eligibility_checked', actor, actor.accountId, input.beneficiaryAccountId, input.programmeRef, 'allowed', null);
    return this.sponsorEligibilityProjection(input.programmeRef, input.beneficiaryIdentityRef, eligibility);
  }

  async coordinate(input: {
    sponsor: unknown;
    beneficiary: unknown;
    programmeRef: string;
    beneficiaryIdentityRef: string;
    personId: PersonId;
    purpose: HealthContextPurpose;
    policy: Omit<WorkflowResolveInput, 'actor' | 'requesterAccountId' | 'requesterRole' | 'action'>;
    request: Parameters<ProviderWorkflowExecutionAdapter['submitSeeker']>[1];
  }): Promise<{ beneficiary: ReturnType<EnterpriseBenefitJourney['beneficiaryProjection']>; sponsor: ReturnType<EnterpriseBenefitJourney['sponsorProjection']> }> {
    const sponsor = this.requireActor(input.sponsor, 'Sponsor authority required');
    const beneficiary = this.requireActor(input.beneficiary, 'Independent beneficiary authority required');
    if (sponsor.accountId === beneficiary.accountId) throw new EnterpriseBenefitJourneyError('forbidden', 'Sponsor may not impersonate beneficiary');
    const eligibility = await this.programmes.resolve({ sponsor, programmeRef: input.programmeRef, beneficiaryIdentityRef: input.beneficiaryIdentityRef });
    if (!eligibility || !eligibility.eligible || eligibility.administrativeStatus !== 'ELIGIBLE')
      throw new EnterpriseBenefitJourneyError('ineligible', 'Beneficiary is not eligible for this programme');
    const authorization = await this.consent.assertActive({ actor: beneficiary, personId: input.personId, purpose: input.purpose }).catch(() => {
      throw new EnterpriseBenefitJourneyError('consent_denied', 'Independent beneficiary consent required');
    });
    if (input.request.seekerAccountId !== beneficiary.accountId || input.policy.targetAccountId === beneficiary.accountId)
      throw new EnterpriseBenefitJourneyError('forbidden', 'Beneficiary-bound request authority required');
    const workflow = await this.execution.submitSeeker(
      { ...input.policy, actor: beneficiary, requesterAccountId: beneficiary.accountId, requesterRole: 'SEEKER', action: 'SEEKER_REQUEST' },
      input.request
    );
    const timestamp = this.now().toISOString();
    const record: EnterpriseBenefitRecord = {
      id: randomUUID(), correlationId: workflow.executed && workflow.request ? workflow.request.auditCorrelationId : randomUUID(),
      sponsorAccountId: sponsor.accountId, programmeRef: input.programmeRef, beneficiaryIdentityRef: input.beneficiaryIdentityRef,
      beneficiaryAccountId: beneficiary.accountId, eligibility, consentReference: `health-context:${authorization.accountId}:${input.personId}:${input.purpose}`,
      workflow, createdAt: timestamp, updatedAt: timestamp,
    };
    this.records.set(record.id, record);
    const denialReason = 'reason' in workflow.policy ? workflow.policy.reason : null;
    this.recordAudit('coordination_requested', beneficiary, sponsor.accountId, beneficiary.accountId, input.programmeRef, workflow.executed ? 'allowed' : 'denied', denialReason);
    return { beneficiary: this.beneficiaryProjection(record), sponsor: this.sponsorProjection(record) };
  }

  beneficiaryProjection(record: EnterpriseBenefitRecord) {
    return { recordId: record.id, correlationId: record.correlationId, programmeRef: record.programmeRef, eligibility: record.eligibility.administrativeStatus, coordination: record.workflow?.executed ? 'REQUEST_SUBMITTED' as const : 'REQUEST_NOT_SUBMITTED' as const, request: record.workflow?.executed ? record.workflow.request ?? null : null };
  }

  sponsorProjection(record: EnterpriseBenefitRecord) {
    return { recordId: record.id, correlationId: record.correlationId, programmeRef: record.programmeRef, eligibility: record.eligibility.administrativeStatus, coordination: record.workflow?.executed ? 'REQUEST_SUBMITTED' as const : 'REQUEST_NOT_SUBMITTED' as const };
  }

  /** A sponsor receives programme administration only, never beneficiary or clinical detail. */
  readSponsorStatus(sponsor: unknown, recordId: string) {
    const actor = this.requireActor(sponsor, 'Sponsor authority required');
    const record = this.mustGet(recordId);
    if (actor.accountId !== record.sponsorAccountId)
      throw new EnterpriseBenefitJourneyError('forbidden', 'Sponsor record authority required');
    this.recordAudit('projection_read', actor, record.sponsorAccountId, record.beneficiaryAccountId, record.programmeRef, 'allowed', null);
    return this.sponsorProjection(record);
  }

  /** A beneficiary may read their request projection but is not given sponsor authority. */
  readBeneficiaryStatus(beneficiary: unknown, recordId: string) {
    const actor = this.requireActor(beneficiary, 'Beneficiary authority required');
    const record = this.mustGet(recordId);
    if (actor.accountId !== record.beneficiaryAccountId)
      throw new EnterpriseBenefitJourneyError('forbidden', 'Beneficiary record authority required');
    this.recordAudit('projection_read', actor, record.sponsorAccountId, record.beneficiaryAccountId, record.programmeRef, 'allowed', null);
    return this.beneficiaryProjection(record);
  }

  allAudit() { return [...this.audit]; }

  private sponsorEligibilityProjection(programmeRef: string, beneficiaryIdentityRef: string, eligibility: EnterpriseEligibility) {
    return { programmeRef, beneficiaryIdentityRef, eligibility: eligibility.administrativeStatus, version: eligibility.version, validUntil: eligibility.validUntil };
  }

  private requireActor(value: unknown, message: string): AccountAuthorization {
    if (!isAccountAuthorization(value)) throw new EnterpriseBenefitJourneyError('unauthenticated', message);
    return value;
  }

  private nonEmpty(value: string, label: string) {
    if (!value || !value.trim()) throw new EnterpriseBenefitJourneyError('invalid_input', `${label} required`);
  }

  private mustGet(recordId: string) {
    this.nonEmpty(recordId, 'Benefit record ID');
    const record = this.records.get(recordId);
    if (!record) throw new EnterpriseBenefitJourneyError('unknown_record', 'Benefit record not found');
    return record;
  }

  private recordAudit(action: EnterpriseAuditEvent['action'], actor: AccountAuthorization, sponsorAccountId: string, beneficiaryAccountId: string, programmeRef: string, permission: EnterpriseAuditEvent['permission'], reason: string | null) {
    this.audit.push({ correlationId: randomUUID(), action, actorAccountId: actor.accountId, sponsorAccountId, beneficiaryAccountId, programmeRef, timestamp: this.now().toISOString(), permission, reason });
  }
}
