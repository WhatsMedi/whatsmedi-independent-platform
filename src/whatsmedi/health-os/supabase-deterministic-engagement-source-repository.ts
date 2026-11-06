import { createHash } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  isAccountAuthorization,
  type AccountAuthorization,
} from '../operations/account-authorization';
import {
  DeterministicEngagementSourceError,
  type DeterministicEngagementSource,
  type DeterministicEngagementSourceRepository,
} from './deterministic-engagement-sources';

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

/** Server-only adapter; no browser client receives this RPC authority. */
export class SupabaseDeterministicEngagementSourceRepository
  implements DeterministicEngagementSourceRepository
{
  constructor(private readonly db: SupabaseClient) {}

  async apply(
    actor: AccountAuthorization,
    commandKey: string,
    operation: 'create' | 'cancel',
    payload: Record<string, unknown>
  ): Promise<DeterministicEngagementSource> {
    if (!isAccountAuthorization(actor))
      throw new DeterministicEngagementSourceError('Application authorization required', '42501');
    const { data, error } = await this.db.rpc(
      'whatsmedi_health_deterministic_engagement_source_apply',
      {
        p_account: actor.accountId,
        p_actor: actor.userId,
        p_key: commandKey,
        p_operation: operation,
        p_payload: payload,
        p_payload_sha256: payloadSha256(payload),
      }
    );
    if (error)
      throw new DeterministicEngagementSourceError(
        'Deterministic engagement source storage unavailable',
        error.code ?? 'P0001'
      );
    if (!data || typeof data !== 'object')
      throw new DeterministicEngagementSourceError(
        'Malformed deterministic engagement source result',
        'P0001'
      );
    return data as DeterministicEngagementSource;
  }
}
