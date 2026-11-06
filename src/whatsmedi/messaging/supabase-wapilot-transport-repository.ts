import { createHash } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  isAccountAuthorization,
  type AccountAuthorization,
} from '../operations/account-authorization';
import {
  WaPilotTransportError,
  type WaPilotTransportRepository,
  type WaPilotTransportResult,
  type WaPilotTransportSnapshot,
} from './wapilot-transport';

function canonicalJson(value: unknown): unknown {
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(canonicalJson);
  const record = value as Record<string, unknown>;
  return Object.fromEntries(Object.keys(record).sort().map((key) => [key, canonicalJson(record[key])]));
}

function payloadHash(payload: Record<string, unknown>) {
  return createHash('sha256').update(JSON.stringify(canonicalJson(payload))).digest('hex');
}

function requireActor(actor: AccountAuthorization) {
  if (!isAccountAuthorization(actor))
    throw new WaPilotTransportError('Application authorization required', '42501');
  return actor;
}

/** Server-only RPC adapter. It accepts only a server-derived AccountAuthorization. */
export class SupabaseWaPilotTransportRepository implements WaPilotTransportRepository {
  constructor(private readonly db: SupabaseClient) {}

  async apply(
    actor: AccountAuthorization,
    commandKey: string,
    operation: 'register_inbound' | 'queue_outbound' | 'schedule_retry' | 'mark_unavailable',
    payload: Record<string, unknown>
  ): Promise<WaPilotTransportResult> {
    const trusted = requireActor(actor);
    const { data, error } = await this.db.rpc('whatsmedi_wapilot_transport_apply', {
      p_account: trusted.accountId,
      p_actor: trusted.userId,
      p_key: commandKey,
      p_operation: operation,
      p_payload: payload,
      p_payload_sha256: payloadHash(payload),
    });
    if (error)
      throw new WaPilotTransportError('WaPilot transport storage rejected the command', error.code ?? 'P0001');
    if (!data || typeof data !== 'object')
      throw new WaPilotTransportError('Malformed WaPilot transport result', 'P0001');
    return data as WaPilotTransportResult;
  }

  async read(actor: AccountAuthorization, channelIdentityId: string): Promise<WaPilotTransportSnapshot> {
    const trusted = requireActor(actor);
    const { data, error } = await this.db.rpc('whatsmedi_wapilot_transport_snapshot', {
      p_account: trusted.accountId,
      p_actor: trusted.userId,
      p_channel: channelIdentityId,
    });
    if (error)
      throw new WaPilotTransportError('WaPilot transport snapshot denied', error.code ?? 'P0001');
    if (!data || typeof data !== 'object')
      throw new WaPilotTransportError('Malformed WaPilot transport snapshot', 'P0001');
    return data as WaPilotTransportSnapshot;
  }
}
