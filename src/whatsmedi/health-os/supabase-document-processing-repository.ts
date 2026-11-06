import { createHash } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { AccountAuthorization } from '../operations/account-authorization';
import { isAccountAuthorization } from '../operations/account-authorization';
import { HealthVaultError } from './document-vault';
import type {
  HealthVaultProcessingOperation,
  HealthVaultProcessingRepository,
  HealthVaultProcessingResult,
  HealthVaultProcessingSnapshot,
} from './document-processing-authority';

function requireAuthorization(actor: AccountAuthorization) {
  if (!isAccountAuthorization(actor))
    throw new HealthVaultError('Application authorization required', '42501');
  return actor;
}

function value<T>(data: unknown): T {
  if (!data || typeof data !== 'object' || (data as { error?: unknown }).error)
    throw new HealthVaultError('Health Vault processing request rejected', 'P0001');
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

/** Server-only adapter for the forward-only Health Vault processing RPCs. */
export class SupabaseHealthVaultProcessingRepository
  implements HealthVaultProcessingRepository
{
  constructor(private readonly db: SupabaseClient) {}

  async apply(
    actor: AccountAuthorization,
    commandKey: string,
    operation: HealthVaultProcessingOperation,
    payload: Record<string, unknown>
  ): Promise<HealthVaultProcessingResult> {
    const trusted = requireAuthorization(actor);
    const { data, error } = await this.db.rpc(
      'whatsmedi_health_vault_processing_apply',
      {
        p_account: trusted.accountId,
        p_actor: trusted.userId,
        p_key: commandKey,
        p_operation: operation,
        p_payload: payload,
        p_payload_sha256: payloadSha256(payload),
      }
    );
    if (error)
      throw new HealthVaultError(
        'Health Vault processing storage unavailable',
        error.code ?? 'P0001'
      );
    return value<HealthVaultProcessingResult>(data);
  }

  async read(
    actor: AccountAuthorization,
    documentId: string,
    versionId: string
  ): Promise<HealthVaultProcessingSnapshot> {
    const trusted = requireAuthorization(actor);
    const { data, error } = await this.db.rpc(
      'whatsmedi_health_vault_processing_snapshot',
      {
        p_account: trusted.accountId,
        p_actor: trusted.userId,
        p_document: documentId,
        p_version: versionId,
      }
    );
    if (error)
      throw new HealthVaultError(
        'Health Vault processing storage unavailable',
        error.code ?? 'P0001'
      );
    return value<HealthVaultProcessingSnapshot>(data);
  }
}
