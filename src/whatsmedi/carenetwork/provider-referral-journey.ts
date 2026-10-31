import type { HealthContextPurpose } from '../health-context/types';
import type { PersonId } from '../identity/types';
import {
  isAccountAuthorization,
  type AccountAuthorization,
} from '../operations/account-authorization';
import type { JourneyState } from '../operations/journey-state';
import {
  ServiceRequestContractEngine,
  isProviderEligible,
  requestStateJourneyState,
  type ProviderEligibility,
  type ServiceRequest,
  type ServiceRequestState,
} from './service-request-contract';
import {
  HealthContextConsentAuthority,
  type CareNetworkRequestPort,
  type JourneyProjectionPort,
} from './seeker-provider-journey';

export type ReferralProvider = Readonly<{
  accountId: string;
  providerId: string;
  eligibility: ProviderEligibility;
}>;

export interface ReferralSourceResolver {
  resolve(accountId: string): Promise<ReferralProvider | null>;
}

export interface ReferralTargetResolver {
  resolve(category: ProviderEligibility['providerCategory']): Promise<ReferralProvider | null>;
}

export const REFERRAL_ROUTE_POLICY = [
  ['DOCTOR', 'DIAGNOSTIC_LAB'],
  ['DOCTOR', 'IMAGING_CENTRE'],
  ['CLINIC', 'HOSPITAL'],
  ['HOSPITAL', 'HOMECARE_AGENCY'],
  ['HOSPITAL', 'NURSING_PROVIDER'],
  ['HOSPITAL', 'AMBULANCE_SERVICE'],
  ['PHYSIOTHERAPIST', 'DOCTOR'],
  ['PHARMACY', 'DOCTOR'],
  ['MENTAL_HEALTH_PROFESSIONAL', 'DOCTOR'],
] as const;

export class ProviderReferralJourneyError extends Error {
  constructor(
    readonly code: 'unauthenticated' | 'forbidden' | 'consent_denied' | 'provider_ineligible' | 'route_denied' | 'unknown_referral',
    message: string
  ) {
    super(message);
  }
}

type ReferralInput = {
  id: string;
  idempotencyKey: string;
  personId: PersonId;
  purpose: HealthContextPurpose;
  targetCategory: ProviderEligibility['providerCategory'];
  serviceDescriptor: string;
  journeyId: string;
  channel: 'provider_workspace' | 'web';
};

export type ReferralAudit = Readonly<{
  requestId: string;
  correlationId: string;
  actorId: string;
  accountId: string;
  state: ServiceRequestState;
  journeyState: JourneyState;
  action: 'submitted' | 'acknowledged' | 'accepted' | 'declined';
  timestamp: string;
}>;

/**
 * Server-only referral composition. Provider A is bound to its own authoritative
 * account before calling J0; J0 is not modified or bypassed. No CareCircle data
 * is consumed, so membership can never confer patient-information authority.
 */
export class ProviderReferralJourney {
  private readonly snapshots = new Map<string, ServiceRequest>();
  private readonly audit: ReferralAudit[] = [];

  constructor(
    private readonly requests: ServiceRequestContractEngine,
    private readonly consent: HealthContextConsentAuthority,
    private readonly sources: ReferralSourceResolver,
    private readonly targets: ReferralTargetResolver,
    private readonly careNetwork: CareNetworkRequestPort,
    private readonly journeys: JourneyProjectionPort,
    private readonly now: () => Date = () => new Date()
  ) {}

  async submit(actor: unknown, input: ReferralInput) {
    this.requireActor(actor);
    const source = await this.sources.resolve(actor.accountId);
    const target = await this.targets.resolve(input.targetCategory);
    if (!source || source.accountId !== actor.accountId || !isProviderEligible(source.eligibility))
      throw new ProviderReferralJourneyError('provider_ineligible', 'Eligible source provider required');
    if (!target || !isProviderEligible(target.eligibility) || target.accountId === source.accountId)
      throw new ProviderReferralJourneyError('provider_ineligible', 'Independent eligible target provider required');
    if (!this.routeAllowed(source.eligibility.providerCategory, target.eligibility.providerCategory))
      throw new ProviderReferralJourneyError('route_denied', 'Provider referral route is not permitted');
    const consent = await this.consent.assertActive({ actor, personId: input.personId, purpose: input.purpose });
    const request = this.requests.createDraft(actor, {
      id: input.id,
      idempotencyKey: input.idempotencyKey,
      // This identifies the initiating provider, never a patient record.
      seekerIdentityRef: `provider-referral:${source.providerId}`,
      seekerAccountId: actor.accountId,
      targetAccountId: target.accountId,
      providerCategory: target.eligibility.providerCategory,
      serviceDescriptor: input.serviceDescriptor,
      journeyId: input.journeyId,
      consentReference: `health-context:${consent.accountId}:${input.personId}:${input.purpose}`,
      consentScope: input.purpose === 'appointment_booking' ? 'appointment_booking' : 'care_coordination',
      channel: input.channel,
    }, target.eligibility);
    if (request.state !== 'DRAFT') return this.mustRead(request.id);
    const submitted = this.requests.transition(actor, request.id, request.version, 'SUBMITTED');
    this.snapshots.set(submitted.id, submitted);
    await this.careNetwork.route({ request: submitted, target });
    await this.project(submitted, actor, 'submitted');
    return submitted;
  }

  async respond(actor: unknown, requestId: string, version: number, state: Extract<ServiceRequestState, 'ACKNOWLEDGED' | 'ACCEPTED' | 'DECLINED'>) {
    this.requireActor(actor);
    const current = this.mustRead(requestId);
    if (actor.accountId !== current.targetAccountId)
      throw new ProviderReferralJourneyError('forbidden', 'Receiving provider authority required');
    const updated = this.requests.transition(actor, requestId, version, state);
    this.snapshots.set(updated.id, updated);
    await this.careNetwork.respond({ request: updated, provider: actor, state });
    await this.project(updated, actor, state === 'ACKNOWLEDGED' ? 'acknowledged' : state === 'ACCEPTED' ? 'accepted' : 'declined');
    return updated;
  }

  getSourceStatus(actor: unknown, requestId: string) {
    this.requireActor(actor);
    const request = this.mustRead(requestId);
    if (actor.accountId !== request.seekerAccountId)
      throw new ProviderReferralJourneyError('forbidden', 'Referring provider authority required');
    return { requestId: request.id, state: request.state, version: request.version, journeyState: requestStateJourneyState[request.state] };
  }

  allAudit() { return [...this.audit]; }

  private routeAllowed(source: ProviderEligibility['providerCategory'], target: ProviderEligibility['providerCategory']) {
    return REFERRAL_ROUTE_POLICY.some(([from, to]) => from === source && to === target);
  }

  private async project(request: ServiceRequest, actor: AccountAuthorization, action: ReferralAudit['action']) {
    const journeyState = requestStateJourneyState[request.state];
    await this.journeys.project({ request, state: journeyState, actor });
    this.audit.push({ requestId: request.id, correlationId: request.auditCorrelationId, actorId: actor.userId, accountId: actor.accountId, state: request.state, journeyState, action, timestamp: this.now().toISOString() });
  }

  private requireActor(actor: unknown): asserts actor is AccountAuthorization {
    if (!isAccountAuthorization(actor))
      throw new ProviderReferralJourneyError('unauthenticated', 'Authoritative provider actor required');
  }

  private mustRead(requestId: string) {
    const request = this.snapshots.get(requestId);
    if (!request) throw new ProviderReferralJourneyError('unknown_referral', 'Referral unavailable');
    return request;
  }
}
