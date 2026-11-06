import type { PersonId } from '../identity/types';
import {
  isAccountAuthorization,
  type AccountAuthorization,
} from '../operations/account-authorization';

const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const date = /^\d{4}-\d\d-\d\d$/;
const time = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const timestamp = /^\d{4}-\d\d-\d\dT.*(?:Z|[+-]\d\d:\d\d)$/;

export type MedicationReminderScheduleSource =
  | 'user_confirmed'
  | 'provider_confirmed'
  | 'document_verified';
export type MedicationReminderRuleStatus = 'active' | 'paused' | 'cancelled';
export type MedicationReminderOccurrenceStatus =
  | 'delivery_pending'
  | 'snoozed'
  | 'cancelled';
export type MedicationReminderOperation =
  | 'create'
  | 'pause'
  | 'resume'
  | 'cancel'
  | 'materialize_due'
  | 'snooze';

export interface MedicationReminderRule {
  id: string;
  medicationId: string;
  scheduleSource: MedicationReminderScheduleSource;
  localTime: string;
  timezone: string;
  startDate: string;
  endDate: string | null;
  status: MedicationReminderRuleStatus;
  createdAt: string;
}

export interface MedicationReminderOccurrence {
  id: string;
  ruleId: string;
  dueAt: string;
  status: MedicationReminderOccurrenceStatus;
  snoozedUntil: string | null;
  createdAt: string;
}

export interface MedicationReminderSnapshot {
  rules: MedicationReminderRule[];
  occurrences: MedicationReminderOccurrence[];
}

export interface MedicationReminderResult {
  ruleId: string;
  occurrenceId?: string;
  dueAt?: string;
  status: MedicationReminderRuleStatus | MedicationReminderOccurrenceStatus;
  snoozedUntil?: string;
  replayed: boolean;
}

export interface MedicationReminderRepository {
  apply(
    actor: AccountAuthorization,
    commandKey: string,
    operation: MedicationReminderOperation,
    payload: Record<string, unknown>
  ): Promise<MedicationReminderResult>;
  read(
    actor: AccountAuthorization,
    personId: PersonId
  ): Promise<MedicationReminderSnapshot>;
}

export class MedicationReminderError extends Error {
  constructor(message: string, readonly code: string) {
    super(message);
  }
}

function reject(message: string): never {
  throw new MedicationReminderError(message, '22023');
}

function trusted(actor: AccountAuthorization) {
  if (!isAccountAuthorization(actor))
    throw new MedicationReminderError('Application authorization required', '42501');
  return actor;
}

function requireUuid(value: unknown, label: string) {
  if (typeof value !== 'string' || !uuid.test(value)) reject(`Malformed ${label}`);
  return value;
}

function requireCommandKey(value: unknown) {
  if (typeof value !== 'string' || value.length < 8 || value.length > 200)
    reject('Malformed medication reminder idempotency key');
  return value;
}

function requireDate(value: unknown, label: string) {
  if (typeof value !== 'string' || !date.test(value)) reject(`Malformed ${label}`);
  const parsed = new Date(`${value}T12:00:00.000Z`);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value)
    reject(`Malformed ${label}`);
  return value;
}

function requireText(value: unknown, label: string, max: number) {
  if (typeof value !== 'string' || !value.trim() || value.length > max)
    reject(`${label} required`);
  return value.trim();
}

function requireTimestamp(value: unknown, label: string) {
  if (typeof value !== 'string' || !timestamp.test(value) || !Number.isFinite(Date.parse(value)))
    reject(`Malformed ${label}`);
  return new Date(value).toISOString();
}

function requireTimezone(value: unknown) {
  if (typeof value !== 'string' || !/^[A-Za-z][A-Za-z0-9_+./-]{0,127}$/.test(value))
    reject('Recognised IANA timezone required');
  try {
    new Intl.DateTimeFormat('en-CA', { timeZone: value }).format();
  } catch {
    reject('Recognised IANA timezone required');
  }
  return value;
}

function localParts(instant: Date, timezone: string) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(instant);
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value);
  return {
    year: value('year'), month: value('month'), day: value('day'),
    hour: value('hour'), minute: value('minute'), second: value('second'),
  };
}

/**
 * Converts a confirmed local daily time without using the host timezone.
 *
 * On a DST fallback, PostgreSQL's `make_timestamptz` chooses the later
 * standard-time instant.  Enumerating the nearby observed offsets gives the
 * TypeScript boundary the same canonical answer and rejects skipped times.
 */
export function reminderDueInstant(
  localDate: string,
  localTime: string,
  timezone: string
) {
  const day = requireDate(localDate, 'local due date');
  if (typeof localTime !== 'string' || !time.test(localTime))
    reject('Malformed local reminder time');
  const zone = requireTimezone(timezone);
  const [year, month, calendarDay] = day.split('-').map(Number);
  const [hour, minute] = localTime.split(':').map(Number);
  const target = Date.UTC(year, month - 1, calendarDay, hour, minute, 0);
  const offsets = new Set<number>();
  for (let hourOffset = -36; hourOffset <= 36; hourOffset += 1) {
    const sample = target + hourOffset * 60 * 60 * 1000;
    const actual = localParts(new Date(sample), zone);
    const actualAsUtc = Date.UTC(
      actual.year,
      actual.month - 1,
      actual.day,
      actual.hour,
      actual.minute,
      actual.second
    );
    offsets.add(actualAsUtc - sample);
  }
  const candidates = [...offsets]
    .map((offset) => target - offset)
    .filter((candidate) => {
      const actual = localParts(new Date(candidate), zone);
      return (
        actual.year === year &&
        actual.month === month &&
        actual.day === calendarDay &&
        actual.hour === hour &&
        actual.minute === minute &&
        actual.second === 0
      );
    });
  if (candidates.length) return new Date(Math.max(...candidates)).toISOString();
  reject('Local reminder time does not exist in the selected timezone');
}

export class MedicationReminderService {
  constructor(private readonly repository: MedicationReminderRepository) {}

  async create(
    authorization: AccountAuthorization,
    input: {
      personId: PersonId;
      commandKey: string;
      medicationId: string;
      scheduleSource: MedicationReminderScheduleSource;
      scheduleReference: string;
      localTime: string;
      timezone: string;
      startDate: string;
      endDate?: string | null;
    }
  ) {
    const actor = trusted(authorization);
    const personId = requireUuid(input.personId, 'person identifier') as PersonId;
    if (!['user_confirmed', 'provider_confirmed', 'document_verified'].includes(input.scheduleSource))
      reject('Confirmed schedule source required');
    if (typeof input.localTime !== 'string' || !time.test(input.localTime))
      reject('Malformed local reminder time');
    const startDate = requireDate(input.startDate, 'reminder start date');
    const endDate = input.endDate == null ? null : requireDate(input.endDate, 'reminder end date');
    if (endDate !== null && endDate < startDate)
      reject('Reminder end date precedes start date');
    return this.repository.apply(actor, requireCommandKey(input.commandKey), 'create', {
      personId,
      medicationId: requireUuid(input.medicationId, 'medication identifier'),
      scheduleSource: input.scheduleSource,
      scheduleReference: requireText(input.scheduleReference, 'Schedule reference', 240),
      localTime: input.localTime,
      timezone: requireTimezone(input.timezone),
      startDate,
      endDate,
    });
  }

  private rulePayload(personId: PersonId, ruleId: string) {
    return {
      personId: requireUuid(personId, 'person identifier'),
      ruleId: requireUuid(ruleId, 'reminder rule identifier'),
    };
  }

  async pause(authorization: AccountAuthorization, input: { personId: PersonId; commandKey: string; ruleId: string }) {
    return this.repository.apply(trusted(authorization), requireCommandKey(input.commandKey), 'pause', this.rulePayload(input.personId, input.ruleId));
  }

  async resume(authorization: AccountAuthorization, input: { personId: PersonId; commandKey: string; ruleId: string }) {
    return this.repository.apply(trusted(authorization), requireCommandKey(input.commandKey), 'resume', this.rulePayload(input.personId, input.ruleId));
  }

  async cancel(authorization: AccountAuthorization, input: { personId: PersonId; commandKey: string; ruleId: string; reason: string }) {
    return this.repository.apply(trusted(authorization), requireCommandKey(input.commandKey), 'cancel', {
      ...this.rulePayload(input.personId, input.ruleId),
      reason: requireText(input.reason, 'Cancellation reason', 1000),
    });
  }

  async materializeDue(
    authorization: AccountAuthorization,
    input: {
      personId: PersonId;
      commandKey: string;
      rule: Pick<MedicationReminderRule, 'id' | 'localTime' | 'timezone'>;
      localDate: string;
    }
  ) {
    const dueAt = reminderDueInstant(input.localDate, input.rule.localTime, input.rule.timezone);
    return this.repository.apply(trusted(authorization), requireCommandKey(input.commandKey), 'materialize_due', {
      ...this.rulePayload(input.personId, input.rule.id),
      dueAt,
    });
  }

  async snooze(
    authorization: AccountAuthorization,
    input: { personId: PersonId; commandKey: string; ruleId: string; occurrenceId: string; snoozedUntil: string }
  ) {
    return this.repository.apply(trusted(authorization), requireCommandKey(input.commandKey), 'snooze', {
      ...this.rulePayload(input.personId, input.ruleId),
      occurrenceId: requireUuid(input.occurrenceId, 'reminder occurrence identifier'),
      snoozedUntil: requireTimestamp(input.snoozedUntil, 'snooze instant'),
    });
  }

  async read(authorization: AccountAuthorization, personId: PersonId) {
    return this.repository.read(trusted(authorization), requireUuid(personId, 'person identifier') as PersonId);
  }
}
