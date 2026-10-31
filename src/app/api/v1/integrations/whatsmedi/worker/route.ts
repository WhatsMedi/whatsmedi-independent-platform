import { requireRole, toErrorResponse } from '@/lib/auth/account';
import { supabaseAdmin } from '@/lib/automations/admin-client';
import {
  requireSameOrigin,
  failure,
} from '@/whatsmedi/pharmacy-bridge/authority';
import { processBridgeBatch } from '@/whatsmedi/pharmacy-bridge/worker';
export const runtime = 'nodejs';
export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    const ctx = await requireRole('admin');
    return Response.json(
      await processBridgeBatch(supabaseAdmin(), ctx.accountId),
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (e) {
    if (e instanceof Error && 'status' in e) return toErrorResponse(e);
    return failure(e);
  }
}
