import type { SupabaseClient } from '@supabase/supabase-js';
import { rpc } from './authority';
export async function processBridgeBatch(
  db: SupabaseClient,
  accountId: string,
  max = 10
) {
  if (!Number.isInteger(max) || max < 1 || max > 50)
    throw new Error('invalid_batch_limit');
  let processed = 0,
    failed = 0;
  for (let i = 0; i < max; i++) {
    const c = await rpc(db, 'wm_bridge_claim', { p_account: accountId });
    if (!c) break;
    try {
      await rpc(db, 'wm_bridge_finish', {
        p_id: c.id,
        p_account: accountId,
        p_lease: c.lease_id,
      });
      processed++;
    } catch {
      await rpc(db, 'wm_bridge_fail', {
        p_id: c.id,
        p_account: accountId,
        p_lease: c.lease_id,
        p_error: 'projection_failed',
      });
      failed++;
    }
  }
  return { processed, failed };
}
