import type { SupabaseClient } from '@supabase/supabase-js';
import { isAccountAuthorization, type AccountAuthorization } from '../operations/account-authorization';
import { OperationalError } from '../operations/service';

export type OperationalHealthMap = {
  privacyMode: 'account_aggregate_only';
  supply: { location: string; capability: string; deliveryMode: string; providerCount: number; activeServiceCount: number }[];
  requestStates: { state: string; count: number }[];
  eventCount: number;
  latestHealthEventAt: string | null;
  latestProviderRequestAt: string | null;
  generatedAt: string;
};

const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const count = (v: unknown) => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
const timestamp = (v: unknown): v is string => typeof v === 'string' && Number.isFinite(Date.parse(v));
const code = (v: unknown): v is string => typeof v === 'string' && /^[a-z0-9_.:-]{1,80}$/i.test(v);
const unavailable = () => new OperationalError('HealthMap projection unavailable', 'P0001');

/** Uses the existing account-authorised Postgres projection. No second event ledger. */
export async function readOperationalHealthMap(db: SupabaseClient, actor: AccountAuthorization): Promise<OperationalHealthMap> {
  if (!isAccountAuthorization(actor)) throw new OperationalError('Application authorization required', '42501');
  const { data, error } = await db.rpc('whatsmedi_healthmap_operational_snapshot', { p_account: actor.accountId, p_actor: actor.userId });
  if (error) throw new OperationalError('HealthMap projection unavailable', error.code);
  if (!object(data) || data.accountId !== actor.accountId || data.privacyMode !== 'aggregate_only' || data.containsPersonIds !== false ||
      !Array.isArray(data.supply) || !Array.isArray(data.providerRequestStates) || !Array.isArray(data.healthEventTypes) ||
      !object(data.freshness) || !timestamp(data.generatedAt)) throw unavailable();
  // Whitelist fields. Never forward arbitrary RPC data or raw person/provider identifiers.
  const supply = data.supply.map((row: unknown) => {
    if (!object(row) || !count(row.providerCount) || !count(row.activeServiceCount)) throw unavailable();
    return { location: code(row.location) ? row.location : 'UNSPECIFIED', capability: code(row.capability) ? row.capability : 'UNSPECIFIED', deliveryMode: code(row.deliveryMode) ? row.deliveryMode : 'UNSPECIFIED', providerCount: row.providerCount as number, activeServiceCount: row.activeServiceCount as number };
  });
  const requestStates = data.providerRequestStates.map((row: unknown) => {
    if (!object(row) || !code(row.state) || !count(row.count)) throw unavailable();
    return { state: row.state, count: row.count as number };
  });
  let eventCount = 0;
  for (const row of data.healthEventTypes) {
    if (!object(row) || !count(row.count)) throw unavailable();
    eventCount += row.count as number;
    if (!Number.isSafeInteger(eventCount)) throw unavailable();
  }
  return { privacyMode: 'account_aggregate_only', supply, requestStates, eventCount,
    latestHealthEventAt: timestamp(data.freshness.latestHealthEventAt) ? data.freshness.latestHealthEventAt : null,
    latestProviderRequestAt: timestamp(data.freshness.latestProviderRequestAt) ? data.freshness.latestProviderRequestAt : null,
    generatedAt: data.generatedAt };
}
