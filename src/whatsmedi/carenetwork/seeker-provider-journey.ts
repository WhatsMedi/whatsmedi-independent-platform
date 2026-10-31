import type { HealthContextAuthorizationRepository } from '../health-context/authorization';
import type { HealthContextPurpose } from '../health-context/types';
import type { PersonId } from '../identity/types';
import {
  isAccountAuthorization,
  type AccountAuthorization,
} from '../operations/account-authorization';
import type { JourneyState } from '../operations/journey-state';
import {
  ServiceRequestContractEngine,
  ServiceRequestContractError,
  isProviderEligible,
  requestStateJourneyState,
  type ProviderEligibility,
  type ServiceRequest,
  type ServiceRequestAudit,
  type ServiceRequestState,
} from './service-request-contract';

export type ProviderTarget = Readonly<{
  accountId: string;
  providerId: string;
  eligibility: ProviderEligibility;
}>;

/** Server-side target lookup only. A browser-provided provider/account ID is not authority. */
export interface ProviderTargetResolver {
  resolve(category: ProviderEligibility['providerCategory']): Promise<ProviderTarget | null>;
}

/** Existing CareNetwork persistence/routing is deliberately behind this boundary. */
export interface CareNetworkRequestPort {
  route(input: { request: ServiceRequest; target: ProviderTarget }): Promise<void>;
  respond(input: {
    request: ServiceRequest;
    provider: AccountAuthorization;
    state: Extract<ServiceRequestState, 'ACKNOWLEDGED' | 'ACCEPTED' | 'DECLINED'>;
  }): Promise<void>;
}

/** This adapter emits a projection only; it does not write Health OS in J1. */
export interface JourneyProjectionPort {
  project(input: {
    request: ServiceRequest;
    state: JourneyState;
    actor: AccountAuthorization;
  }): Promise<void>;
}

export type JourneyAudit = Readonly<{
  requestId: string;
  correlationId: string;
  actorId: string;
  accountId: string;
  state: ServiceRequestState;
  journeyState: JourneyState;
  action: 'submitted' | 'acknowledged' | 'accepted' | 'declined' | 'cancelled';
  timestamp: string;
}>;

export class SeekerProviderJourneyError extends Error {
  constructor(
    readonly code: 'unauthenticated' | 'forbidden' | 'consent_denied' | 'provider_ineligible' | 'unknown_request',
    message: string
  ) {
    super(message);
  }
}

export class HealthContextConsentAuthority {
  constructor(private readonly authorizations: HealthContextAuthorizationRepository) {}

  async assertActive(input: {
    actor: AccountAuthorization;
    personId: PersonId;
    purpose: HealthContextPurpose;
  }) {
    const authorization = await this.authorizations.getAuthorization(
      input.actor.accountId,
      input.personId,
      'patient',
      input.personId,
      input.purpose
    );
    const expired = authorization?.expiresAt != null && Date.parse(authorization.expiresAt) <= Date.now();
    if (!authorization || authorization.status !== 'active' || expired)
      throw new SeekerProviderJourneyError('consent_denied', 'Active consent authority required');
    return authorization;
  }
}

type SubmitInput = Omit<
  ServiceRequest,
  | 'state'
  | 'version'
  | 'createdAt'
  | 'updatedAt'
  | 'auditCorrelationId'
  | 'targetAccountId'
  | 'consentReference'
> & {
  personId: PersonId;
  purpose: HealthContextPurpose;
};

/**
 * V3-candidate server-only composition adapter. It invokes actual J0, account
 * authorization and Health Context contracts; persistence/delivery ports remain
 * injected and explicitly synthetic in offline tests.
 */
export class SeekerProviderJourney {
  private readonly snapshots = new Map<string, ServiceRequest>();
  private readonly audit: JourneyAudit[] = [];

  constructor(
    private readonly requests: ServiceRequestContractEngine,
    private readonly consent: HealthContextConsentAuthority,
    private readonly targets: ProviderTargetResolver,
    private readonly careNetwork: CareNetworkRequestPort,
    private readonly journeys: JourneyProjectionPort,
    private readonly now: () => Date = () => new Date()
  ) {}

  async submit(actor: unknown, input: SubmitInput) {
    this.requireActor(actor);
    const consent = await this.consent.assertActive({ actor, personId: input.personId, purpose: input.purpose });
    const target = await this.targets.resolve(input.providerCategory);
    if (!target || !isProviderEligible(target.eligibility))
      throw new SeekerProviderJourneyError('provider_ineligible', 'Eligible provider target required');
    const request = this.requests.createDraft(
      actor,
      {
        ...input,
        seekerAccountId: actor.accountId,
        targetAccountId: target.accountId,
        consentReference: `health-context:${consent.accountId}:${input.personId}:${input.purpose}`,
      },
      target.eligibility
    );
    // J0 returns the same logical request for an idempotent replay. Do not route
    // or project a second submission once the first transition has succeeded.
    if (request.state !== 'DRAFT') return this.mustRead(request.id);
    const submitted = this.requests.transition(actor, request.id, request.version, 'SUBMITTED');
    this.snapshots.set(submitted.id, submitted);
    await this.careNetwork.route({ request: submitted, target });
    await this.project(submitted, actor, 'submitted');
    return submitted;
  }

  async respond(
    actor: unknown,
    requestId: string,
    version: number,
    state: Extract<ServiceRequestState, 'ACKNOWLEDGED' | 'ACCEPTED' | 'DECLINED'>
  ) {
    this.requireActor(actor);
    const current = this.mustRead(requestId);
    if (actor.accountId !== current.targetAccountId)
      throw new SeekerProviderJourneyError('forbidden', 'Target provider authority required');
    const updated = this.requests.transition(actor, requestId, version, state);
    this.snapshots.set(updated.id, updated);
    await this.careNetwork.respond({ request: updated, provider: actor, state });
    await this.project(updated, actor, this.action(state));
    return updated;
  }

  async cancel(actor: unknown, requestId: string, version: number) {
    this.requireActor(actor);
    const current = this.mustRead(requestId);
    if (actor.accountId !== current.seekerAccountId)
      throw new SeekerProviderJourneyError('forbidden', 'Seeker authority required');
    const updated = this.requests.transition(actor, requestId, version, 'CANCELLED');
    this.snapshots.set(updated.id, updated);
    await this.project(updated, actor, 'cancelled');
    return updated;
  }

  getSeekerStatus(actor: unknown, requestId: string) {
    this.requireActor(actor);
    const request = this.mustRead(requestId);
    if (actor.accountId !== request.seekerAccountId)
      throw new SeekerProviderJourneyError('forbidden', 'Seeker authority required');
    return { requestId: request.id, state: request.state, version: request.version, journeyState: requestStateJourneyState[request.state] };
  }

  allAudit(): readonly JourneyAudit[] {
    return [...this.audit];
  }

  contractAudit(): readonly ServiceRequestAudit[] {
    return this.requests.allAudit();
  }

  private async project(request: ServiceRequest, actor: AccountAuthorization, action: JourneyAudit['action']) {
    const journeyState = requestStateJourneyState[request.state];
    await this.journeys.project({ request, state: journeyState, actor });
    this.audit.push({ requestId: request.id, correlationId: request.auditCorrelationId, actorId: actor.userId, accountId: actor.accountId, state: request.state, journeyState, action, timestamp: this.now().toISOString() });
  }

  private requireActor(actor: unknown): asserts actor is AccountAuthorization {
    if (!isAccountAuthorization(actor))
      throw new SeekerProviderJourneyError('unauthenticated', 'Authoritative actor required');
  }

  private mustRead(requestId: string) {
    const request = this.snapshots.get(requestId);
    if (!request)
      throw new SeekerProviderJourneyError('unknown_request', 'Request not available to this journey');
    return request;
  }

  private action(state: 'ACKNOWLEDGED' | 'ACCEPTED' | 'DECLINED'): JourneyAudit['action'] {
    return state === 'ACKNOWLEDGED' ? 'acknowledged' : state === 'ACCEPTED' ? 'accepted' : 'declined';
  }
}

export { ServiceRequestContractError };
