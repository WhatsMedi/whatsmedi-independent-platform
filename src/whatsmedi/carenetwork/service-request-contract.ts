import { randomUUID } from 'node:crypto';
import {
  isAccountAuthorization,
  type AccountAuthorization,
} from '../operations/account-authorization';
import { isProviderType, type ProviderType } from '../provider-experience/provider-type-registry';
import { type JourneyState } from '../operations/journey-state';

export const SERVICE_REQUEST_STATES = [
  'DRAFT',
  'SUBMITTED',
  'ACKNOWLEDGED',
  'ACCEPTED',
  'DECLINED',
  'CANCELLED',
  'COMPLETED',
  'CLOSED',
] as const;
export type ServiceRequestState = (typeof SERVICE_REQUEST_STATES)[number];

export type ServiceRequest = Readonly<{
  id: string;
  idempotencyKey: string;
  seekerIdentityRef: string;
  seekerAccountId: string;
  targetAccountId: string;
  providerCategory: ProviderType;
  serviceDescriptor: string;
  journeyId: string;
  consentReference: string;
  consentScope: 'care_coordination' | 'appointment_booking';
  channel: 'web' | 'whatsapp' | 'provider_workspace';
  state: ServiceRequestState;
  version: number;
  createdAt: string;
  updatedAt: string;
  auditCorrelationId: string;
}>;

export type ProviderEligibility = Readonly<{
  providerCategory: ProviderType;
  verificationStatus: 'pending_review' | 'verified' | 'suspended' | 'missing';
  credentialsComplete: boolean;
  organisationVerified: boolean;
  paused: boolean;
}>;

export type ServiceRequestAudit = Readonly<{
  correlationId: string;
  actorId: string;
  accountId: string;
  requestId: string;
  previousState: ServiceRequestState | null;
  newState: ServiceRequestState | null;
  permission: 'allowed' | 'denied';
  action: 'create' | 'submit' | 'acknowledge' | 'accept' | 'decline' | 'cancel' | 'complete' | 'close';
  timestamp: string;
  reason: string | null;
}>;

export class ServiceRequestContractError extends Error {
  constructor(
    readonly code:
      | 'unauthenticated'
      | 'forbidden'
      | 'invalid_request'
      | 'invalid_state'
      | 'stale_version'
      | 'ineligible_provider'
      | 'idempotency_conflict'
      | 'verified_outcome_required',
    message: string
  ) {
    super(message);
  }
}

const transitions: Record<ServiceRequestState, readonly ServiceRequestState[]> = {
  DRAFT: ['SUBMITTED', 'CANCELLED'],
  SUBMITTED: ['ACKNOWLEDGED', 'DECLINED', 'CANCELLED'],
  ACKNOWLEDGED: ['ACCEPTED', 'DECLINED', 'CANCELLED'],
  ACCEPTED: ['COMPLETED', 'CANCELLED'],
  DECLINED: ['CLOSED'],
  CANCELLED: ['CLOSED'],
  COMPLETED: ['CLOSED'],
  CLOSED: [],
};

/** Maps the request lifecycle onto the existing, authoritative journey spine. */
export const requestStateJourneyState: Readonly<Record<ServiceRequestState, JourneyState>> = {
  DRAFT: 'CREATED',
  SUBMITTED: 'INTAKE',
  ACKNOWLEDGED: 'NEED_IDENTIFIED',
  ACCEPTED: 'SERVICE_SELECTED',
  DECLINED: 'ACTION_FAILED',
  CANCELLED: 'ACTION_FAILED',
  COMPLETED: 'ACTION_COMPLETED',
  CLOSED: 'CLOSED',
};

function requireActor(actor: unknown): asserts actor is AccountAuthorization {
  if (!isAccountAuthorization(actor))
    throw new ServiceRequestContractError('unauthenticated', 'Authoritative actor required');
}

function nonEmpty(value: unknown, label: string) {
  if (typeof value !== 'string' || value.trim().length === 0)
    throw new ServiceRequestContractError('invalid_request', `${label} required`);
  return value.trim();
}

export function isProviderEligible(eligibility: ProviderEligibility) {
  return (
    isProviderType(eligibility.providerCategory) &&
    eligibility.verificationStatus === 'verified' &&
    eligibility.credentialsComplete &&
    eligibility.organisationVerified &&
    !eligibility.paused
  );
}

export function canRequestTransition(from: ServiceRequestState, to: ServiceRequestState) {
  return transitions[from].includes(to);
}

type RequestInput = Omit<ServiceRequest, 'state' | 'version' | 'createdAt' | 'updatedAt' | 'auditCorrelationId'>;

/**
 * Offline contract adapter. It deliberately has no database, transport, matching,
 * payment, prescription, clinical, or messaging side effect. Durable enforcement
 * remains a future server/database integration concern.
 */
export class ServiceRequestContractEngine {
  private readonly requests = new Map<string, ServiceRequest>();
  private readonly idempotency = new Map<string, { fingerprint: string; requestId: string }>();
  private readonly audit: ServiceRequestAudit[] = [];

  constructor(private readonly clock: () => Date = () => new Date()) {}

  allAudit() {
    return [...this.audit];
  }

  createDraft(actor: unknown, input: RequestInput, eligibility: ProviderEligibility) {
    requireActor(actor);
    this.assertInput(actor, input, eligibility);
    const fingerprint = JSON.stringify({ ...input, targetAccountId: input.targetAccountId });
    const idempotencyScope = `${actor.accountId}:${input.idempotencyKey}`;
    const replay = this.idempotency.get(idempotencyScope);
    if (replay) {
      if (replay.fingerprint !== fingerprint)
        throw new ServiceRequestContractError('idempotency_conflict', 'Idempotency key payload conflict');
      return this.mustGet(replay.requestId);
    }
    if (this.requests.has(input.id))
      throw new ServiceRequestContractError('invalid_request', 'Request ID already exists');
    const now = this.clock().toISOString();
    const request: ServiceRequest = {
      ...input,
      state: 'DRAFT',
      version: 1,
      createdAt: now,
      updatedAt: now,
      auditCorrelationId: randomUUID(),
    };
    this.requests.set(request.id, request);
    this.idempotency.set(idempotencyScope, { fingerprint, requestId: request.id });
    this.record(request, actor, null, 'DRAFT', 'allowed', 'create', null);
    return request;
  }

  transition(
    actor: unknown,
    requestId: string,
    version: number,
    next: ServiceRequestState,
    options: { verifiedOutcome?: boolean } = {}
  ) {
    requireActor(actor);
    const request = this.mustGet(requestId);
    if (!Number.isInteger(version) || version !== request.version)
      throw new ServiceRequestContractError('stale_version', 'Request state version is stale');
    if (!canRequestTransition(request.state, next))
      throw new ServiceRequestContractError('invalid_state', 'Request transition is not permitted');
    this.assertTransitionActor(request, actor, next);
    if (next === 'COMPLETED' && options.verifiedOutcome !== true)
      throw new ServiceRequestContractError('verified_outcome_required', 'Verified outcome required');
    const updated: ServiceRequest = {
      ...request,
      state: next,
      version: request.version + 1,
      updatedAt: this.clock().toISOString(),
    };
    this.requests.set(request.id, updated);
    this.record(updated, actor, request.state, next, 'allowed', this.action(next), null);
    return updated;
  }

  private assertInput(actor: AccountAuthorization, input: RequestInput, eligibility: ProviderEligibility) {
    for (const [value, label] of [
      [input.id, 'Request ID'], [input.idempotencyKey, 'Idempotency key'],
      [input.seekerIdentityRef, 'Seeker identity reference'], [input.seekerAccountId, 'Seeker account'],
      [input.targetAccountId, 'Target account'], [input.serviceDescriptor, 'Service descriptor'],
      [input.journeyId, 'Journey ID'], [input.consentReference, 'Consent reference'],
    ] as const) nonEmpty(value, label);
    if (actor.accountId !== input.seekerAccountId)
      throw new ServiceRequestContractError('forbidden', 'Seeker account authority required');
    if (input.seekerAccountId === input.targetAccountId)
      throw new ServiceRequestContractError('forbidden', 'Provider target must be independent');
    if (!isProviderType(input.providerCategory) || input.providerCategory !== eligibility.providerCategory)
      throw new ServiceRequestContractError('invalid_request', 'Unsupported provider category');
    if (!['care_coordination', 'appointment_booking'].includes(input.consentScope))
      throw new ServiceRequestContractError('invalid_request', 'Consent scope invalid');
    if (!isProviderEligible(eligibility))
      throw new ServiceRequestContractError('ineligible_provider', 'Provider is not eligible');
  }

  private assertTransitionActor(request: ServiceRequest, actor: AccountAuthorization, next: ServiceRequestState) {
    const seekerAction = next === 'SUBMITTED' || next === 'CANCELLED';
    const providerAction = next === 'ACKNOWLEDGED' || next === 'ACCEPTED' || next === 'DECLINED' || next === 'COMPLETED';
    const closer = next === 'CLOSED';
    if (seekerAction && actor.accountId !== request.seekerAccountId)
      throw new ServiceRequestContractError('forbidden', 'Seeker authority required');
    if (providerAction && actor.accountId !== request.targetAccountId)
      throw new ServiceRequestContractError('forbidden', 'Provider authority required');
    if (closer && actor.accountId !== request.seekerAccountId && actor.accountId !== request.targetAccountId)
      throw new ServiceRequestContractError('forbidden', 'Request participant authority required');
  }

  private mustGet(id: string) {
    const request = this.requests.get(id);
    if (!request)
      throw new ServiceRequestContractError('invalid_request', 'Unknown request');
    return request;
  }

  private action(next: ServiceRequestState): ServiceRequestAudit['action'] {
    switch (next) {
      case 'SUBMITTED': return 'submit';
      case 'ACKNOWLEDGED': return 'acknowledge';
      case 'ACCEPTED': return 'accept';
      case 'DECLINED': return 'decline';
      case 'CANCELLED': return 'cancel';
      case 'COMPLETED': return 'complete';
      case 'CLOSED': return 'close';
      case 'DRAFT': return 'create';
    }
  }

  private record(request: ServiceRequest, actor: AccountAuthorization, previousState: ServiceRequestState | null, newState: ServiceRequestState | null, permission: 'allowed' | 'denied', action: ServiceRequestAudit['action'], reason: string | null) {
    this.audit.push({ correlationId: request.auditCorrelationId, actorId: actor.userId, accountId: actor.accountId, requestId: request.id, previousState, newState, permission, action, timestamp: this.clock().toISOString(), reason });
  }
}
