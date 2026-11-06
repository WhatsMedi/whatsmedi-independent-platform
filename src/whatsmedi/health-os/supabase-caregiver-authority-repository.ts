import { createHash } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { PersonId } from '../identity/types';
import type { AccountAuthorization } from '../operations/account-authorization';
import { isAccountAuthorization } from '../operations/account-authorization';
import {
  CaregiverAuthorityError,
  type CaregiverAuthorityRepository,
  type CaregiverCommandResult,
  type CaregiverOperation,
  type CaregiverPermission,
} from './caregiver-authority';

function requireAuthorization(actor: AccountAuthorization) {
  if (!isAccountAuthorization(actor))
    throw new CaregiverAuthorityError('Application authorization required', '42501');
  return actor;
}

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

function payloadSha256(payload: Record<string, unknown>) {
  return createHash('sha256')
    .update(JSON.stringify(canonicalJson(payload)))
    .digest('hex');
}

/** Server-only RPC adapter for the caregiver authority contract. */
export class SupabaseCaregiverAuthorityRepository
  implements CaregiverAuthorityRepository
{
  constructor(private readonly db: SupabaseClient) {}

  async apply(
    actor: AccountAuthorization,
    commandKey: string,
    operation: CaregiverOperation,
    payload: Record<string, unknown>
  ): Promise<CaregiverCommandResult> {
    const trusted = requireAuthorization(actor);
    const { data, error } = await this.db.rpc('whatsmedi_caregiver_apply', {
      p_account: trusted.accountId,
      p_actor: trusted.userId,
      p_key: commandKey,
      p_operation: operation,
      p_payload: payload,
      p_payload_sha256: payloadSha256(payload),
    });
    if (error)
      throw new CaregiverAuthorityError(
        'Caregiver authority request rejected',
        error.code ?? 'P0001'
      );
    if (!data || typeof data !== 'object')
      throw new CaregiverAuthorityError('Malformed caregiver authority result', 'P0001');
    return data as CaregiverCommandResult;
  }

  async assertScope(
    actor: AccountAuthorization,
    personId: PersonId,
    permission: CaregiverPermission
  ): Promise<void> {
    const trusted = requireAuthorization(actor);
    const { error } = await this.db.rpc('whatsmedi_caregiver_assert_scope', {
      p_account: trusted.accountId,
      p_actor: trusted.userId,
      p_person: personId,
      p_permission: permission,
    });
    if (error)
      throw new CaregiverAuthorityError(
        'Caregiver scope denied',
        error.code ?? 'P0001'
      );
  }
}
