import type { SupabaseClient } from '@supabase/supabase-js';
import type { PersonId } from '../identity/types';
import type { HealthContextPurpose } from '../health-context/types';
import {
  isAccountAuthorization,
  type AccountAuthorization,
} from '../operations/account-authorization';
import type {
  HealthOSRepository,
  HealthOSBody,
  HealthOSBoundary,
} from './repository';
import type {
  HealthOSCommand,
  HealthOSConsent,
  HealthOSDomain,
  HealthOSEvent,
  HealthOSFact,
  HealthOSSource,
} from './types';
import { HealthOSError } from './service';
import { validatePerson, validateCommand, validatePurpose } from './validation';

type Row = Record<string, unknown>;
type EventRow = Parameters<typeof mapEvent>[0];
interface Snapshot {
  person: HealthOSBoundary['person'];
  consent: HealthOSConsent[];
  conditions: Row[];
  medications: Row[];
  allergies: Row[];
  observations: Row[];
  documents: Row[];
  encounters: Row[];
  appointments: {
    id: string;
    status: string;
    scheduled_at: string | null;
    journey_id: string | null;
    metadata: Record<string, unknown> | null;
  }[];
  journeys: { id: string; state: string }[];
  tasks: {
    id: string;
    title: string;
    status: string;
    due_at: string | null;
    journey_id: string | null;
  }[];
  follow_ups: {
    id: string;
    status: string;
    scheduled_at: string | null;
    journey_id: string | null;
  }[];
  outcomes: { id: string; result: string; journey_id: string | null }[];
  events: EventRow[];
  audit: HealthOSBody['audit'];
}

export class SupabaseHealthOSRepository implements HealthOSRepository {
  constructor(private readonly db: SupabaseClient) {}
  private actor(actor: AccountAuthorization) {
    if (!isAccountAuthorization(actor))
      throw new HealthOSError('Application authorization required', '42501');
    return actor;
  }
  private async call<T>(
    name: string,
    args: Record<string, unknown>
  ): Promise<T> {
    const { data, error } = await this.db.rpc(name, args);
    if (error)
      throw new HealthOSError('Health OS storage unavailable', error.code);
    if (!data || data.error)
      throw new HealthOSError(
        'Health OS request rejected',
        data?.error ?? 'XX000'
      );
    return data as T;
  }
  async read(
    actor: AccountAuthorization,
    personId: PersonId,
    purpose: HealthContextPurpose
  ) {
    const authorization = this.actor(actor);
    validatePerson(personId);
    validatePurpose(purpose);
    const raw = await this.call<Snapshot>('whatsmedi_health_os_snapshot', {
      p_account: authorization.accountId,
      p_actor: authorization.userId,
      p_person: personId,
      p_purpose: purpose,
    });
    const body: HealthOSBody = {
      conditions: mapFacts(
        'condition',
        raw.conditions,
        'display_text',
        'status',
        'onset_date'
      ),
      medications: mapFacts(
        'medication',
        raw.medications,
        'medication_name',
        'status',
        'start_date'
      ),
      allergies: mapFacts('allergy', raw.allergies, 'allergen', 'status', null),
      observations: mapFacts(
        'observation',
        raw.observations,
        'display_text',
        'interpretation',
        'measured_at'
      ),
      reports: mapFacts(
        'document',
        raw.documents,
        'title',
        'extraction_status',
        'document_date'
      ),
      encounters: mapFacts(
        'encounter',
        raw.encounters,
        'title',
        'status',
        'occurred_at'
      ),
      appointments: raw.appointments.map((row) => ({
        id: row.id,
        status: row.status,
        scheduledAt: row.scheduled_at,
        journeyId: row.journey_id,
        bookingState:
          typeof row.metadata?.bookingState === 'string'
            ? row.metadata.bookingState
            : null,
      })),
      journeys: raw.journeys.map((row) => ({ id: row.id, state: row.state })),
      tasks: raw.tasks.map((row) => ({
        id: row.id,
        title: row.title,
        status: row.status,
        dueAt: row.due_at,
        journeyId: row.journey_id,
      })),
      followUps: raw.follow_ups.map((row) => ({
        id: row.id,
        status: row.status,
        scheduledAt: row.scheduled_at,
        journeyId: row.journey_id,
      })),
      outcomes: raw.outcomes.map((row) => ({
        id: row.id,
        result: row.result,
        journeyId: row.journey_id,
      })),
      timeline: raw.events.map(mapEvent),
      audit: raw.audit,
    };
    return {
      boundary: {
        membership: 'active' as const,
        person: raw.person,
        consent: raw.consent,
      },
      body,
    };
  }
  async commit(actor: AccountAuthorization, command: HealthOSCommand) {
    const authorization = this.actor(actor);
    validateCommand(command);
    const result = await this.call<{ event: EventRow; replayed: boolean }>(
      'whatsmedi_health_os_record',
      {
        p_account: authorization.accountId,
        p_actor: authorization.userId,
        p_command: command,
      }
    );
    return { event: mapEvent(result.event), replayed: result.replayed };
  }
}

function mapFacts(
  domain: HealthOSDomain,
  rows: Record<string, unknown>[],
  textKey: string,
  statusKey: string,
  effectiveKey: string | null
): HealthOSFact[] {
  return rows.map((row) => ({
    accountId: String(row.account_id),
    personId: String(row.person_id) as PersonId,
    recordedBy: (row.recorded_by as string | null) ?? null,
    valueNumeric: (row.value_numeric as number | null) ?? null,
    valueText: (row.value_text as string | null) ?? null,
    unit: (row.unit as string | null) ?? null,
    code: (row.code as string | null) ?? null,
    codeSystem: (row.code_system as string | null) ?? null,
    domain,
    id: String(row.id),
    displayText: String(
      row[textKey] ?? row.document_type ?? row.encounter_type ?? ''
    ),
    status: String(row[statusKey] ?? ''),
    source: row.source as HealthOSSource,
    sourceReference: (row.source_reference as string | null) ?? null,
    verificationStatus:
      row.verification_status as HealthOSFact['verificationStatus'],
    recordedAt: String(row.recorded_at),
    effectiveAt: effectiveKey
      ? ((row[effectiveKey] as string | null) ?? null)
      : null,
  }));
}

function mapEvent(row: {
  id: string;
  account_id: string;
  person_id: string;
  event_type: string;
  source: HealthOSSource;
  occurred_at: string;
  recorded_by: string | null;
  metadata: Record<string, unknown> | null;
  source_reference: string | null;
}): HealthOSEvent {
  const metadata = row.metadata ?? {};
  const relatedId =
    typeof metadata.relatedId === 'string' ? metadata.relatedId : '';
  const relatedType =
    typeof metadata.relatedType === 'string' ? metadata.relatedType : '';
  const safe: HealthOSEvent['metadata'] = {};
  for (const [key, value] of Object.entries(metadata)) {
    if (
      value === null ||
      ['string', 'number', 'boolean'].includes(typeof value)
    )
      safe[key] = value as string | number | boolean | null;
  }
  return {
    eventId: row.id,
    accountId: row.account_id,
    personId: row.person_id as PersonId,
    actorId: row.recorded_by ?? '',
    eventType: row.event_type,
    source: row.source,
    timestamp: row.occurred_at,
    correlationId:
      typeof metadata.correlationId === 'string' && metadata.correlationId
        ? metadata.correlationId
        : null,
    relatedEntity:
      relatedId && relatedType ? { type: relatedType, id: relatedId } : null,
    metadata: safe,
  };
}
