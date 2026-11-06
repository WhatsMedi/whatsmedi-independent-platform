import { createHash } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { PersonId } from '../identity/types';
import {
  isAccountAuthorization,
  type AccountAuthorization,
} from '../operations/account-authorization';
import {
  HealthEngagementError,
  type HealthEngagementCandidate,
  type HealthEngagementRepository,
} from './engagement-candidates';

function requireAuthorization(actor: AccountAuthorization) {
  if (!isAccountAuthorization(actor))
    throw new HealthEngagementError('Application authorization required', '42501');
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

function result<T>(data: unknown): T {
  if (!data || typeof data !== 'object')
    throw new HealthEngagementError('Engagement request rejected', 'P0001');
  return data as T;
}

/** Server-only Supabase adapter for the deterministic engagement ledger. */
export class SupabaseHealthEngagementRepository
  implements HealthEngagementRepository
{
  constructor(private readonly db: SupabaseClient) {}

  async apply(
    actor: AccountAuthorization,
    commandKey: string,
    operation: 'materialize' | 'suppress' | 'snooze' | 'release_snooze',
    payload: Record<string, unknown>
  ): Promise<HealthEngagementCandidate> {
    const trusted = requireAuthorization(actor);
    const { data, error } = await this.db.rpc('whatsmedi_health_engagement_apply', {
      p_account: trusted.accountId,
      p_actor: trusted.userId,
      p_key: commandKey,
      p_operation: operation,
      p_payload: payload,
      p_payload_sha256: payloadSha256(payload),
    });
    if (error)
      throw new HealthEngagementError(
        'Engagement storage unavailable',
        error.code ?? 'P0001'
      );
    return result<HealthEngagementCandidate>(data);
  }

  async read(
    actor: AccountAuthorization,
    personId: PersonId
  ): Promise<HealthEngagementCandidate[]> {
    const trusted = requireAuthorization(actor);
    const { data, error } = await this.db.rpc('whatsmedi_health_engagement_snapshot', {
      p_account: trusted.accountId,
      p_actor: trusted.userId,
      p_person: personId,
    });
    if (error)
      throw new HealthEngagementError(
        'Engagement storage unavailable',
        error.code ?? 'P0001'
      );
    if (!Array.isArray(data))
      throw new HealthEngagementError('Engagement snapshot rejected', 'P0001');
    return data as HealthEngagementCandidate[];
  }
}
