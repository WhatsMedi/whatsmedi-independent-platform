import type { PersonId } from '../identity/types';
import {
  isAccountAuthorization,
  type AccountAuthorization,
} from '../operations/account-authorization';

export const DETERMINISTIC_ENGAGEMENT_SOURCE_KINDS = [
  'DAILY_HEALTH_BRIEF',
  'REFILL_DUE',
  'PREVENTIVE_CARE_DUE',
  'FITNESS_PROGRESS',
  'NEXT_BEST_ACTION',
] as const;

export type DeterministicEngagementCandidateKind =
  (typeof DETERMINISTIC_ENGAGEMENT_SOURCE_KINDS)[number];
export type DeterministicEngagementSourceKind =
  | 'daily_brief_schedule'
  | 'medication_refill_plan'
  | 'preventive_care_plan'
  | 'fitness_checkin_plan'
  | 'approved_next_action';
export type DeterministicEngagementSourceCode =
  | 'daily_check_in'
  | 'refill_review'
  | 'preventive_review'
  | 'fitness_checkin'
  | 'review_follow_up'
  | 'review_appointment'
  | 'review_report'
  | 'review_reminder';
export type DeterministicEngagementSourceAuthority =
  | 'user_confirmed'
  | 'provider_confirmed';

export interface DeterministicEngagementSource {
  sourceId: string;
  personId: PersonId;
  candidateKind: DeterministicEngagementCandidateKind;
  sourceKind: DeterministicEngagementSourceKind;
  sourceCode: DeterministicEngagementSourceCode;
  consentPurpose: 'care_coordination' | 'medication_action';
  priority: number;
  dueAt: string;
  expiresAt: string;
  status: 'active' | 'cancelled';
  replayed: boolean;
}

export interface DeterministicEngagementSourceRepository {
  apply(
    actor: AccountAuthorization,
    commandKey: string,
    operation: 'create' | 'cancel',
    payload: Record<string, unknown>
  ): Promise<DeterministicEngagementSource>;
}

export class DeterministicEngagementSourceError extends Error {
  constructor(message: string, readonly code: string) {
    super(message);
  }
}

const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const opaqueReference = /^[A-Za-z0-9._:-]{8,200}$/;

function fail(message: string): never {
  throw new DeterministicEngagementSourceError(message, '22023');
}

function trusted(value: AccountAuthorization) {
  if (!isAccountAuthorization(value))
    throw new DeterministicEngagementSourceError('Application authorization required', '42501');
  return value;
}

function requireUuid(value: unknown, label: string) {
  if (typeof value !== 'string' || !uuid.test(value)) fail(`Malformed ${label}`);
  return value;
}

function requireKey(value: unknown) {
  if (typeof value !== 'string' || value.length < 8 || value.length > 200)
    fail('Malformed deterministic engagement source idempotency key');
  return value;
}

function requireTimestamp(value: unknown, label: string) {
  if (typeof value !== 'string' || !Number.isFinite(Date.parse(value)))
    fail(`Valid ${label} required`);
  return new Date(value).toISOString();
}

function requireReference(value: unknown) {
  if (typeof value !== 'string' || !opaqueReference.test(value))
    fail('Opaque source reference required');
  return value;
}

function requirePriority(value: unknown) {
  if (!Number.isInteger(value) || (value as number) < 1 || (value as number) > 100)
    fail('Priority must be between 1 and 100');
  return value as number;
}

function sourceMappingIsValid(
  candidateKind: DeterministicEngagementCandidateKind,
  sourceKind: DeterministicEngagementSourceKind,
  sourceCode: DeterministicEngagementSourceCode
) {
  return (
    (candidateKind === 'DAILY_HEALTH_BRIEF' && sourceKind === 'daily_brief_schedule' && sourceCode === 'daily_check_in') ||
    (candidateKind === 'REFILL_DUE' && sourceKind === 'medication_refill_plan' && sourceCode === 'refill_review') ||
    (candidateKind === 'PREVENTIVE_CARE_DUE' && sourceKind === 'preventive_care_plan' && sourceCode === 'preventive_review') ||
    (candidateKind === 'FITNESS_PROGRESS' && sourceKind === 'fitness_checkin_plan' && sourceCode === 'fitness_checkin') ||
    (candidateKind === 'NEXT_BEST_ACTION' && sourceKind === 'approved_next_action' &&
      ['review_follow_up', 'review_appointment', 'review_report', 'review_reminder'].includes(sourceCode))
  );
}

export interface CreateDeterministicEngagementSourceInput {
  personId: PersonId;
  commandKey: string;
  candidateKind: DeterministicEngagementCandidateKind;
  sourceKind: DeterministicEngagementSourceKind;
  sourceCode: DeterministicEngagementSourceCode;
  sourceAuthority: DeterministicEngagementSourceAuthority;
  /** Opaque server-approved correlation/reference; never health advice text. */
  sourceReference: string;
  medicationId?: string | null;
  priority: number;
  dueAt: string;
  expiresAt: string;
}

/**
 * Server-only authority boundary for factual, transport-free engagement
 * sources. Account and actor always come from a verified authorization; the
 * SQL contract rechecks person membership and subject self-consent.
 */
export class DeterministicEngagementSourceService {
  constructor(private readonly repository: DeterministicEngagementSourceRepository) {}

  async create(
    authorization: AccountAuthorization,
    input: CreateDeterministicEngagementSourceInput
  ) {
    const actor = trusted(authorization);
    if (!DETERMINISTIC_ENGAGEMENT_SOURCE_KINDS.includes(input.candidateKind))
      fail('Unsupported deterministic engagement candidate kind');
    const sourceKinds: readonly DeterministicEngagementSourceKind[] = [
      'daily_brief_schedule',
      'medication_refill_plan',
      'preventive_care_plan',
      'fitness_checkin_plan',
      'approved_next_action',
    ];
    const sourceCodes: readonly DeterministicEngagementSourceCode[] = [
      'daily_check_in',
      'refill_review',
      'preventive_review',
      'fitness_checkin',
      'review_follow_up',
      'review_appointment',
      'review_report',
      'review_reminder',
    ];
    if (!sourceKinds.includes(input.sourceKind) || !sourceCodes.includes(input.sourceCode))
      fail('Unsupported deterministic engagement source');
    if (!['user_confirmed', 'provider_confirmed'].includes(input.sourceAuthority))
      fail('Explicit source authority required');
    if (!sourceMappingIsValid(input.candidateKind, input.sourceKind, input.sourceCode))
      fail('Candidate/source provenance mismatch');
    const dueAt = requireTimestamp(input.dueAt, 'source due time');
    const expiresAt = requireTimestamp(input.expiresAt, 'source expiry time');
    if (Date.parse(expiresAt) <= Date.parse(dueAt))
      fail('Source expiry must follow due time');
    const medicationId = input.medicationId == null
      ? null
      : requireUuid(input.medicationId, 'medication identifier');
    if ((input.candidateKind === 'REFILL_DUE') !== Boolean(medicationId))
      fail('Only refill-review sources may reference medication');
    return this.repository.apply(actor, requireKey(input.commandKey), 'create', {
      personId: requireUuid(input.personId, 'person identifier'),
      candidateKind: input.candidateKind,
      sourceKind: input.sourceKind,
      sourceCode: input.sourceCode,
      sourceAuthority: input.sourceAuthority,
      sourceReference: requireReference(input.sourceReference),
      medicationId,
      priority: requirePriority(input.priority),
      dueAt,
      expiresAt,
    });
  }

  async cancel(
    authorization: AccountAuthorization,
    input: { personId: PersonId; sourceId: string; commandKey: string; reason: string }
  ) {
    const actor = trusted(authorization);
    if (typeof input.reason !== 'string' || !input.reason.trim() || input.reason.length > 1000)
      fail('Source cancellation reason required');
    return this.repository.apply(actor, requireKey(input.commandKey), 'cancel', {
      personId: requireUuid(input.personId, 'person identifier'),
      sourceId: requireUuid(input.sourceId, 'source identifier'),
      reason: input.reason.trim(),
    });
  }
}
