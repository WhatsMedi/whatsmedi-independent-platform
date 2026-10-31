import type { SupabaseClient } from '@supabase/supabase-js';
import type { AccountAuthorization } from '../operations/account-authorization';
import { patient360WithHealthOS } from '../health-os/patient360';
import { reevaluateNext, type NextOutcome } from './next';

/** Authorization and purpose-scoped longitudinal read precede result access. No writes. */
export async function readGate4NextLoop(
  db: SupabaseClient,
  actor: AccountAuthorization,
  personId: string,
  executionId: string,
  now = new Date().toISOString()
) {
  const view = await patient360WithHealthOS(db, actor, personId);
  const execution = await db
    .from('whatsmedi_action_executions')
    .select('result,status')
    .eq('account_id', actor.accountId)
    .eq('person_id', personId)
    .eq('id', executionId)
    .single();
  if (
    execution.error ||
    !execution.data?.result?.next ||
    execution.data.result.next.executionId !== executionId ||
    execution.data.status !== 'completed' ||
    execution.data.result.next.status !== execution.data.result.status
  )
    throw new Error('Persisted Next outcome unavailable');
  const outcome = execution.data.result.next as NextOutcome;
  return { view, outcome, next: reevaluateNext(outcome, view.healthOS, now) };
}
