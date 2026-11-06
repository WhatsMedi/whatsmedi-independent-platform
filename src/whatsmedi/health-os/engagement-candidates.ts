import type { PersonId } from '../identity/types';
import {
  isAccountAuthorization,
  type AccountAuthorization,
} from '../operations/account-authorization';
import type { HealthContextPurpose } from '../health-context/types';
import type {
  HealthOSAppointment,
  HealthOSConsent,
  HealthOSFact,
  HealthOSFollowUp,
  HealthOSState,
} from './types';

export const ENGAGEMENT_KINDS = [
  'DAILY_HEALTH_BRIEF',
  'MEDICATION_DUE',
  'REFILL_DUE',
  'APPOINTMENT_DUE',
  'REPORT_AVAILABLE',
  'PROVIDER_RESPONSE',
  'FOLLOW_UP_DUE',
  'PREVENTIVE_CARE_DUE',
  'FITNESS_PROGRESS',
  'REQUEST_STATUS',
  'NEXT_BEST_ACTION',
] as const;

export type HealthEngagementKind = (typeof ENGAGEMENT_KINDS)[number];
export type HealthEngagementSourceType =
  | 'follow_up'
  | 'health_document'
  | 'appointment'
  | 'medication_reminder'
  | 'provider_request'
  | 'provider_response';
export type HealthEngagementDeliveryStatus =
  | 'delivery_pending'
  | 'suppressed'
  | 'snoozed'
  | 'expired'
  | 'cancelled';

/** Kinds intentionally not emitted until a distinct authoritative source exists. */
export const UNSUPPORTED_ENGAGEMENT_KINDS: readonly HealthEngagementKind[] = [
  'DAILY_HEALTH_BRIEF',
  'REFILL_DUE',
  'PREVENTIVE_CARE_DUE',
  'FITNESS_PROGRESS',
  'NEXT_BEST_ACTION',
] as const;

export interface MaterializeEngagementCandidate {
  personId: PersonId;
  commandKey: string;
  kind: Extract<
    HealthEngagementKind,
    | 'FOLLOW_UP_DUE'
    | 'REPORT_AVAILABLE'
    | 'APPOINTMENT_DUE'
    | 'MEDICATION_DUE'
    | 'REQUEST_STATUS'
    | 'PROVIDER_RESPONSE'
  >;
  sourceType: Extract<
    HealthEngagementSourceType,
    | 'follow_up'
    | 'health_document'
    | 'appointment'
    | 'medication_reminder'
    | 'provider_request'
    | 'provider_response'
  >;
  sourceId: string;
}

export interface HealthEngagementCandidate {
  candidateId: string;
  personId: PersonId;
  kind: HealthEngagementKind;
  sourceType: HealthEngagementSourceType;
  sourceId: string;
  consentPurpose: Extract<
    HealthContextPurpose,
    'care_coordination' | 'appointment_booking' | 'follow_up' | 'medication_action'
  >;
  priority: number;
  scheduledAt: string;
  expiresAt: string;
  deliveryStatus: HealthEngagementDeliveryStatus;
  snoozedUntil?: string | null;
  replayed: boolean;
}

export interface HealthEngagementRepository {
  apply(
    actor: AccountAuthorization,
    commandKey: string,
    operation: 'materialize' | 'suppress' | 'snooze' | 'release_snooze',
    payload: Record<string, unknown>
  ): Promise<HealthEngagementCandidate>;
  read(
    actor: AccountAuthorization,
    personId: PersonId
  ): Promise<HealthEngagementCandidate[]>;
}

export class HealthEngagementError extends Error {
  constructor(
    message: string,
    readonly code: string
  ) {
    super(message);
  }
}

const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function fail(message: string): never {
  throw new HealthEngagementError(message, '22023');
}

function requireActor(actor: AccountAuthorization) {
  if (!isAccountAuthorization(actor))
    throw new HealthEngagementError('Application authorization required', '42501');
  return actor;
}

function requireUuid(value: unknown, label: string) {
  if (typeof value !== 'string' || !uuid.test(value)) fail(`Malformed ${label}`);
  return value;
}

function requireCommandKey(value: unknown) {
  if (typeof value !== 'string' || value.length < 8 || value.length > 200)
    fail('Malformed engagement idempotency key');
  return value;
}

function requireTime(value: unknown, label: string) {
  if (typeof value !== 'string' || !Number.isFinite(Date.parse(value)))
    fail(`Valid ${label} required`);
  return value;
}

export interface EngagementCandidateSourceState {
  person: HealthOSState['person'];
  consent: HealthOSConsent[];
  followUps: Pick<HealthOSFollowUp, 'id' | 'status' | 'scheduledAt'>[];
  reports: Pick<
    HealthOSFact,
    'id' | 'status' | 'verificationStatus' | 'source'
  >[];
  appointments: Pick<
    HealthOSAppointment,
    'id' | 'status' | 'scheduledAt'
  >[];
  medicationOccurrences: {
    id: string;
    status: 'delivery_pending' | 'snoozed' | 'cancelled';
    dueAt: string;
    ruleStatus: 'active' | 'paused' | 'cancelled';
    medicationStatus: 'active' | 'inactive' | 'discontinued';
    medicationVerificationStatus: 'verified' | 'unverified' | 'rejected' | 'superseded';
    medicationSource: 'self_reported' | 'provider_entered' | 'imported' | 'document_extracted' | 'system_recorded' | 'ai_suggested';
  }[];
  providerRequests: {
    id: string;
    state: 'reserved' | 'accepted' | 'rejected' | 'cancelled' | 'failed' | 'completed';
    createdAt: string;
    reservationExpiresAt: string;
  }[];
  /**
   * Immutable Gate-5 admissions only. Callers may supply a convenience
   * snapshot, but the storage RPC independently rechecks the exact request
   * version, provider binding, tenant, person and self-consent before it can
   * materialize a candidate.
   */
  providerResponses?: {
    id: string;
    requestId: string;
    requestVersion: number;
    providerState: 'reserved' | 'accepted' | 'rejected' | 'cancelled' | 'failed' | 'completed';
    currentRequestVersion: number;
    currentRequestState: 'reserved' | 'accepted' | 'rejected' | 'cancelled' | 'failed' | 'completed';
    occurredAt: string;
  }[];
}

function hasActiveSelfConsent(
  state: Pick<EngagementCandidateSourceState, 'person' | 'consent'>,
  purpose: HealthContextPurpose,
  nowMs: number
) {
  return state.consent.some((consent) => {
    if (
      consent.actorType !== 'patient' ||
      consent.actorId !== state.person.id ||
      consent.relationship !== 'self' ||
      consent.purpose !== purpose ||
      consent.status !== 'active'
    )
      return false;
    return (
      consent.expiresAt === null ||
      (Number.isFinite(Date.parse(consent.expiresAt)) &&
        Date.parse(consent.expiresAt) > nowMs)
    );
  });
}

/**
 * Converts only already-authoritative Health OS facts into candidate inputs.
 * It intentionally does not manufacture a daily brief, refill, wellness, or
 * model-derived candidate. Provider responses are emitted
 * only from the immutable Gate-5 admission projection and only while their
 * bound request version remains current. Medication
 * candidates are emitted only from an already materialized deterministic
 * reminder occurrence; this function never creates a medication or schedule.
 */
export function deriveSupportedEngagementCandidates(
  state: EngagementCandidateSourceState,
  now: string
): Omit<MaterializeEngagementCandidate, 'commandKey'>[] {
  const nowMs = Date.parse(now);
  if (!Number.isFinite(nowMs)) throw new TypeError('Valid evaluation time required');
  const candidates: Omit<MaterializeEngagementCandidate, 'commandKey'>[] = [];
  if (hasActiveSelfConsent(state, 'follow_up', nowMs)) {
    for (const followUp of state.followUps) {
      const scheduledAt = followUp.scheduledAt
        ? Date.parse(followUp.scheduledAt)
        : Number.NaN;
      if (
        followUp.status === 'scheduled' &&
        Number.isFinite(scheduledAt) &&
        scheduledAt <= nowMs
      )
        candidates.push({
          personId: state.person.id,
          kind: 'FOLLOW_UP_DUE',
          sourceType: 'follow_up',
          sourceId: followUp.id,
        });
    }
  }
  if (hasActiveSelfConsent(state, 'care_coordination', nowMs)) {
    for (const report of state.reports) {
      if (
        report.status === 'completed' &&
        report.verificationStatus !== 'rejected' &&
        report.verificationStatus !== 'superseded' &&
        report.source !== 'ai_suggested'
      )
        candidates.push({
          personId: state.person.id,
          kind: 'REPORT_AVAILABLE',
          sourceType: 'health_document',
          sourceId: report.id,
        });
    }
  }
  if (hasActiveSelfConsent(state, 'appointment_booking', nowMs)) {
    for (const appointment of state.appointments) {
      const scheduledAt = appointment.scheduledAt
        ? Date.parse(appointment.scheduledAt)
        : Number.NaN;
      if (
        ['scheduled', 'confirmed'].includes(appointment.status) &&
        Number.isFinite(scheduledAt) &&
        scheduledAt <= nowMs
      )
        candidates.push({
          personId: state.person.id,
          kind: 'APPOINTMENT_DUE',
          sourceType: 'appointment',
          sourceId: appointment.id,
        });
    }
    for (const response of state.providerResponses ?? []) {
      const occurredAt = Date.parse(response.occurredAt);
      if (
        response.requestVersion === response.currentRequestVersion &&
        response.providerState === response.currentRequestState &&
        Number.isFinite(occurredAt) &&
        occurredAt <= nowMs
      )
        candidates.push({
          personId: state.person.id,
          kind: 'PROVIDER_RESPONSE',
          sourceType: 'provider_response',
          sourceId: response.id,
        });
    }
  }
  if (hasActiveSelfConsent(state, 'medication_action', nowMs)) {
    for (const occurrence of state.medicationOccurrences) {
      const dueAt = Date.parse(occurrence.dueAt);
      if (
        occurrence.status === 'delivery_pending' &&
        occurrence.ruleStatus === 'active' &&
        occurrence.medicationStatus === 'active' &&
        occurrence.medicationVerificationStatus === 'verified' &&
        occurrence.medicationSource !== 'ai_suggested' &&
        Number.isFinite(dueAt) &&
        dueAt <= nowMs
      )
        candidates.push({
          personId: state.person.id,
          kind: 'MEDICATION_DUE',
          sourceType: 'medication_reminder',
          sourceId: occurrence.id,
        });
    }
  }
  if (hasActiveSelfConsent(state, 'appointment_booking', nowMs)) {
    for (const request of state.providerRequests) {
      const createdAt = Date.parse(request.createdAt);
      const reservationExpiresAt = Date.parse(request.reservationExpiresAt);
      if (
        request.state === 'reserved' &&
        Number.isFinite(createdAt) &&
        Number.isFinite(reservationExpiresAt) &&
        reservationExpiresAt > nowMs
      )
        candidates.push({
          personId: state.person.id,
          kind: 'REQUEST_STATUS',
          sourceType: 'provider_request',
          sourceId: request.id,
        });
    }
    for (const response of state.providerResponses ?? []) {
      const occurredAt = Date.parse(response.occurredAt);
      if (
        response.requestVersion === response.currentRequestVersion &&
        response.providerState === response.currentRequestState &&
        Number.isFinite(occurredAt) &&
        occurredAt <= nowMs
      )
        candidates.push({
          personId: state.person.id,
          kind: 'PROVIDER_RESPONSE',
          sourceType: 'provider_response',
          sourceId: response.id,
        });
    }
  }
  return candidates.sort(
    (left, right) =>
      left.kind.localeCompare(right.kind) || left.sourceId.localeCompare(right.sourceId)
  );
}

/** Server-only control boundary for deterministic, transport-free candidates. */
export class HealthEngagementService {
  constructor(private readonly repository: HealthEngagementRepository) {}

  async materialize(
    actor: AccountAuthorization,
    input: MaterializeEngagementCandidate
  ) {
    const trusted = requireActor(actor);
    if (
      !(
        (input.kind === 'FOLLOW_UP_DUE' && input.sourceType === 'follow_up') ||
        (input.kind === 'REPORT_AVAILABLE' && input.sourceType === 'health_document') ||
        (input.kind === 'APPOINTMENT_DUE' && input.sourceType === 'appointment') ||
        (input.kind === 'MEDICATION_DUE' && input.sourceType === 'medication_reminder') ||
        (input.kind === 'REQUEST_STATUS' && input.sourceType === 'provider_request') ||
        (input.kind === 'PROVIDER_RESPONSE' && input.sourceType === 'provider_response')
      )
    )
      fail('Unsupported engagement candidate/source pair');
    return this.repository.apply(trusted, requireCommandKey(input.commandKey), 'materialize', {
      personId: requireUuid(input.personId, 'person identifier'),
      kind: input.kind,
      sourceType: input.sourceType,
      sourceId: requireUuid(input.sourceId, 'candidate source identifier'),
    });
  }

  async suppress(
    actor: AccountAuthorization,
    input: { personId: PersonId; candidateId: string; commandKey: string }
  ) {
    const trusted = requireActor(actor);
    return this.repository.apply(trusted, requireCommandKey(input.commandKey), 'suppress', {
      personId: requireUuid(input.personId, 'person identifier'),
      candidateId: requireUuid(input.candidateId, 'candidate identifier'),
    });
  }

  async snooze(
    actor: AccountAuthorization,
    input: {
      personId: PersonId;
      candidateId: string;
      commandKey: string;
      until: string;
    }
  ) {
    const trusted = requireActor(actor);
    return this.repository.apply(trusted, requireCommandKey(input.commandKey), 'snooze', {
      personId: requireUuid(input.personId, 'person identifier'),
      candidateId: requireUuid(input.candidateId, 'candidate identifier'),
      until: requireTime(input.until, 'snooze time'),
    });
  }

  async releaseSnooze(
    actor: AccountAuthorization,
    input: { personId: PersonId; candidateId: string; commandKey: string }
  ) {
    const trusted = requireActor(actor);
    return this.repository.apply(
      trusted,
      requireCommandKey(input.commandKey),
      'release_snooze',
      {
        personId: requireUuid(input.personId, 'person identifier'),
        candidateId: requireUuid(input.candidateId, 'candidate identifier'),
      }
    );
  }

  async read(actor: AccountAuthorization, personId: PersonId) {
    return this.repository.read(
      requireActor(actor),
      requireUuid(personId, 'person identifier') as PersonId
    );
  }
}
