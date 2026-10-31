import { getCurrentAccount } from '@/lib/auth/account';
import { supabaseAdmin } from '@/lib/automations/admin-client';
import {
  BridgeError,
  failure,
  isUuid,
  readBounded,
  requireSameOrigin,
  rpc,
} from '@/whatsmedi/pharmacy-bridge/authority';
export const runtime = 'nodejs';
export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    const ctx = await getCurrentAccount();
    const { data: assurance, error: assuranceError } =
      await ctx.supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (assuranceError || assurance.currentLevel !== 'aal2')
      throw new BridgeError('qualified_review_mfa_required');
    const body = JSON.parse(
      Buffer.from(await readBounded(request, 4096)).toString()
    );
    if (!isUuid(body.requestId)) throw new BridgeError('request_required', 400);
    await rpc(supabaseAdmin(), 'wm_bridge_review', {
      p_account: ctx.accountId,
      p_actor: ctx.userId,
      p_request: body.requestId,
    });
    return Response.json(
      { recorded: true },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (e) {
    return failure(e);
  }
}
