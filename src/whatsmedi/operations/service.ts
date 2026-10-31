import type { SupabaseClient } from '@supabase/supabase-js';
import {
  isAccountAuthorization,
  type AccountAuthorization,
} from './account-authorization';

export type Operation =
  | 'provision'
  | 'service'
  | 'entry'
  | 'consent'
  | 'revoke'
  | 'transition'
  | 'communicate'
  | 'communication_claim'
  | 'communication_result';
/** Service-role writes require an application membership decision, not a raw id pair. */
export type Operator = AccountAuthorization;

function requireAuthorization(actor: Operator) {
  if (!isAccountAuthorization(actor))
    throw new OperationalError('Application authorization required', '42501');
  return actor;
}
export class OperationalError extends Error {
  constructor(
    message: string,
    readonly code: string
  ) {
    super(message);
  }
}
export async function operate(
  db: SupabaseClient,
  actor: Operator,
  key: string,
  operation: Operation,
  payload: Record<string, unknown>
) {
  const authorization = requireAuthorization(actor);
  const { data, error } = await db.rpc('whatsmedi_operate', {
    p_account: authorization.accountId,
    p_actor: authorization.userId,
    p_key: key,
    p_operation: operation,
    p_payload: payload,
  });
  if (error) {
    if (error.code === '42501') {
      const audit = await db
        .from('whatsmedi_ai_audit')
        .insert({
          account_id: authorization.accountId,
          correlation_id: key,
          action: 'gate2.operation.denied',
          metadata: {
            actorId: authorization.userId,
            operation,
            decision: 'denied',
          },
        });
      if (audit.error)
        console.error(
          '[gate2] Denial audit persistence unavailable:',
          audit.error.code
        );
    }
    throw new OperationalError(error.message, error.code);
  }
  return data as Record<string, string>;
}
export interface Patient360 {
  person: { id: string; display_name: string | null };
  contacts: { id: string; name: string; phone: string }[];
  journeys: { id: string; state: string; owner_user_id: string }[];
  needs: { id: string; description: string }[];
  steps: { id: string; state: string; completed_at: string }[];
  tasks: { id: string; title: string; status: string; owner_user_id: string }[];
  appointments: {
    id: string;
    status: string;
    scheduled_at: string;
    metadata: Record<string, unknown>;
  }[];
  followUps: { id: string; status: string; scheduled_at: string }[];
  outcomes: { id: string; result: string }[];
  communications: { id: string; status: string; message_id: string | null }[];
  timeline: { id: string; title: string; occurred_at: string }[];
  audit: { id: string; action: string; correlation_id: string }[];
}
export async function patient360(
  db: SupabaseClient,
  actor: Operator,
  personId: string
): Promise<Patient360> {
  const authorization = requireAuthorization(actor);
  const { data, error } = await db.rpc('whatsmedi_patient_360', {
    p_account: authorization.accountId,
    p_actor: authorization.userId,
    p_person: personId,
  });
  if (error) throw new OperationalError(error.message, error.code);
  return data as Patient360;
}
