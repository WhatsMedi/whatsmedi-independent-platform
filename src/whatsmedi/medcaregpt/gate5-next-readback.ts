import type { SupabaseClient } from '@supabase/supabase-js';
import type { AccountAuthorization } from '../operations/account-authorization';
import { patient360WithHealthOS } from '../health-os/patient360';
import { reevaluateProviderNext } from './next';

/** Later provider decisions produce new Next proposals; terminal action history is untouched. */
export async function readGate5NextLoop(
  db: SupabaseClient,
  actor: AccountAuthorization,
  personId: string,
  executionId: string
) {
  const view = await patient360WithHealthOS(db, actor, personId);
  const { data: execution, error } = await db
    .from('whatsmedi_action_executions')
    .select('id,result,request,correlation_id')
    .eq('id', executionId)
    .eq('account_id', actor.accountId)
    .eq('person_id', personId)
    .single();
  if (
    error ||
    execution?.request?.input?.workflow !== 'gate5' ||
    !execution.result?.next?.candidate
  )
    throw new Error('Authorized Gate 5 execution required');
  return {
    view,
    ...reevaluateProviderNext(execution.result.next, view.healthOS),
  };
}
