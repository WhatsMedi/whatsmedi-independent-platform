import type { SupabaseClient } from '@supabase/supabase-js';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { isAccountAuthorization } from '@/whatsmedi/operations/account-authorization';
import {
  OperationalError,
  type Operator,
} from '@/whatsmedi/operations/service';
export interface ProviderExperienceContext {
  providerId: string | null;
  organisationId: string;
  organisationName: string;
  accountId: string;
  providerType: string;
  role: string;
  permissions: string[];
  digitalClinicId: string;
  entitlements: {
    digitalClinic: boolean;
    trialStartsAt: string;
    trialEndsAt: string;
  };
  activatedCapabilities: { crm: boolean; caredesk: boolean };
  counts: {
    appointmentsToday?: number;
    pendingFollowUps?: number;
    openTasks?: number;
  };
}
export interface ValueLedgerSummary {
  start: string;
  end: string;
  metrics: Record<string, number>;
  unsupported: string[];
  financialMetrics: { status: string } | null;
}
export async function experience<T>(
  db: SupabaseClient,
  actor: Operator,
  action: string,
  input: Record<string, unknown> = {}
): Promise<T> {
  if (!isAccountAuthorization(actor))
    throw new OperationalError('Application authorization required', '42501');
  const { data, error } = await db.rpc('whatsmedi_provider_experience', {
    p_account: actor.accountId,
    p_actor: actor.userId,
    p_action: action,
    p_input: { correlationId: randomUUID(), ...input },
  });
  if (error) throw new OperationalError(error.message, error.code);
  if (data?.denied) throw new OperationalError(data.denied, '42501');
  return data as T;
}
export const resolveProviderExperience = (
  db: SupabaseClient,
  actor: Operator
) => experience<ProviderExperienceContext>(db, actor, 'context');
export const valueLedger = (
  db: SupabaseClient,
  actor: Operator,
  period = '7d',
  financial = false,
  bounds: Record<string, unknown> = {}
) =>
  experience<ValueLedgerSummary>(
    db,
    actor,
    financial ? 'ledger_financial' : 'ledger',
    { ...bounds, period }
  );
const hash = (token: string) =>
  createHash('sha256').update(token).digest('hex');

function assertWhatsMediDestination(destination: string) {
  if (
    typeof destination !== 'string' ||
    !destination.startsWith('/') ||
    destination.startsWith('//') ||
    /wacrm/i.test(destination)
  ) {
    throw new OperationalError('WhatsMedi-only handoff destination required', '22P02');
  }
  return destination;
}

export async function createProviderHandoff(
  db: SupabaseClient,
  actor: Operator,
  destination: string
) {
  destination = assertWhatsMediDestination(destination);
  const token = randomBytes(32).toString('base64url');
  const result = await experience<{
    expiresInSeconds: number;
    correlationId: string;
  }>(db, actor, 'handoff_create', { destination, tokenHash: hash(token) });
  return { ...result, url: `/provider/handoff#${token}` };
}
export async function consumeProviderHandoff(
  db: SupabaseClient,
  actor: Operator,
  token: string
) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token))
    throw new OperationalError('Invalid handoff', '42501');
  return experience<{ destination: string }>(db, actor, 'handoff_use', {
    tokenHash: hash(token),
  });
}
/** Caller must supply an already verified channel identity; never expose a phone lookup endpoint. */
export function recognisedProviderSummary(
  db: SupabaseClient,
  verifiedActor: Operator
) {
  return experience<{
    counts: ProviderExperienceContext['counts'];
    workspace: string;
    requiresAuthentication: true;
  }>(db, verifiedActor, 'safe_summary');
}
