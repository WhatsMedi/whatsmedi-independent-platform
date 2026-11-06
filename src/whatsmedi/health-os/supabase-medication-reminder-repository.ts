import { createHash } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { PersonId } from '../identity/types';
import {
  isAccountAuthorization,
  type AccountAuthorization,
} from '../operations/account-authorization';
import {
  MedicationReminderError,
  type MedicationReminderOperation,
  type MedicationReminderRepository,
  type MedicationReminderResult,
  type MedicationReminderSnapshot,
} from './medication-reminders';

function canonicalJson(value: unknown): unknown {
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(canonicalJson);
  const record = value as Record<string, unknown>;
  return Object.fromEntries(
    Object.keys(record)
      .sort()
      .map((key) => [key, canonicalJson(record[key])])
  );
}

function payloadHash(payload: Record<string, unknown>) {
  return createHash('sha256')
    .update(JSON.stringify(canonicalJson(payload)))
    .digest('hex');
}

function requireActor(actor: AccountAuthorization) {
  if (!isAccountAuthorization(actor))
    throw new MedicationReminderError('Application authorization required', '42501');
  return actor;
}

function result<T>(data: unknown): T {
  if (!data || typeof data !== 'object' || (data as { error?: unknown }).error)
    throw new MedicationReminderError('Medication reminder request rejected', 'P0001');
  return data as T;
}

/** Server-only adapter; no browser client receives its service-role authority. */
export class SupabaseMedicationReminderRepository
  implements MedicationReminderRepository
{
  constructor(private readonly db: SupabaseClient) {}

  async apply(
    actor: AccountAuthorization,
    commandKey: string,
    operation: MedicationReminderOperation,
    payload: Record<string, unknown>
  ): Promise<MedicationReminderResult> {
    const trusted = requireActor(actor);
    const { data, error } = await this.db.rpc('whatsmedi_medication_reminder_apply', {
      p_account: trusted.accountId,
      p_actor: trusted.userId,
      p_key: commandKey,
      p_operation: operation,
      p_payload: payload,
      p_payload_sha256: payloadHash(payload),
    });
    if (error)
      throw new MedicationReminderError(
        'Medication reminder storage unavailable',
        error.code ?? 'P0001'
      );
    return result<MedicationReminderResult>(data);
  }

  async read(
    actor: AccountAuthorization,
    personId: PersonId
  ): Promise<MedicationReminderSnapshot> {
    const trusted = requireActor(actor);
    const { data, error } = await this.db.rpc('whatsmedi_medication_reminder_snapshot', {
      p_account: trusted.accountId,
      p_actor: trusted.userId,
      p_person: personId,
    });
    if (error)
      throw new MedicationReminderError(
        'Medication reminder storage unavailable',
        error.code ?? 'P0001'
      );
    return result<MedicationReminderSnapshot>(data);
  }

  /**
   * Separate read boundary for an accepted caregiver grant. It resolves the
   * same server-derived account/user proof, while the RPC verifies the exact
   * MANAGE_REMINDERS scope and the subject's still-active consent.
   */
  async readForCaregiver(
    actor: AccountAuthorization,
    personId: PersonId
  ): Promise<MedicationReminderSnapshot> {
    const trusted = requireActor(actor);
    const { data, error } = await this.db.rpc(
      'whatsmedi_medication_reminder_caregiver_snapshot',
      {
        p_account: trusted.accountId,
        p_actor: trusted.userId,
        p_person: personId,
      }
    );
    if (error)
      throw new MedicationReminderError(
        'Caregiver medication reminder read rejected',
        error.code ?? 'P0001'
      );
    return result<MedicationReminderSnapshot>(data);
  }
}
