import type { SupabaseClient } from '@supabase/supabase-js';
import { createHash } from 'node:crypto';
import type { PersonId } from '../identity/types';
import type { AccountAuthorization } from '../operations/account-authorization';
import { isAccountAuthorization } from '../operations/account-authorization';
import {
  HealthVaultError,
  type HealthVaultCommandResult,
  type HealthVaultOperation,
  type HealthVaultRepository,
  type HealthVaultSnapshot,
} from './document-vault';

function requireAuthorization(actor: AccountAuthorization) {
  if (!isAccountAuthorization(actor))
    throw new HealthVaultError('Application authorization required', '42501');
  return actor;
}

function value<T>(data: unknown): T {
  if (!data || typeof data !== 'object' || (data as { error?: unknown }).error)
    throw new HealthVaultError('Health Vault request rejected', 'P0001');
  return data as T;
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

/** Server-only adapter for the private Health Vault RPC boundary. */
export class SupabaseHealthVaultRepository implements HealthVaultRepository {
  constructor(private readonly db: SupabaseClient) {}

  async apply(
    actor: AccountAuthorization,
    commandKey: string,
    operation: HealthVaultOperation,
    payload: Record<string, unknown>
  ): Promise<HealthVaultCommandResult> {
    const trusted = requireAuthorization(actor);
    const { data, error } = await this.db.rpc('whatsmedi_health_vault_apply', {
      p_account: trusted.accountId,
      p_actor: trusted.userId,
      p_key: commandKey,
      p_operation: operation,
      p_payload: payload,
      p_payload_sha256: payloadSha256(payload),
    });
    if (error)
      throw new HealthVaultError(
        'Health Vault storage unavailable',
        error.code ?? 'P0001'
      );
    return value<HealthVaultCommandResult>(data);
  }

  async read(
    actor: AccountAuthorization,
    personId: PersonId
  ): Promise<HealthVaultSnapshot> {
    const trusted = requireAuthorization(actor);
    const { data, error } = await this.db.rpc('whatsmedi_health_vault_snapshot', {
      p_account: trusted.accountId,
      p_actor: trusted.userId,
      p_person: personId,
    });
    if (error)
      throw new HealthVaultError(
        'Health Vault storage unavailable',
        error.code ?? 'P0001'
      );
    return value<HealthVaultSnapshot>(data);
  }
}
