import { requireOperator } from '@/whatsmedi/operations/auth';
import { resolveProviderExperience } from '@/whatsmedi/provider-experience/service';
import { requireAuthenticatedSeeker } from '@/lib/auth/seeker';
import { supabaseAdmin } from '@/lib/flows/admin-client';
import { isUuid } from '@/whatsmedi/pharmacy-bridge/authority';
const deny = () => Response.json({ error: 'Referral access unavailable' }, { status: 403 });
export async function POST(request: Request) {
  try {
    if (
      request.headers.has('authorization') ||
      request.headers.get('origin') !==
        new URL(process.env.NEXT_PUBLIC_SITE_URL || request.url).origin
    )
      return deny();
    const { action, id, target, consent, provider } = await request.json();
    if (typeof provider !== 'boolean' || (action !== 'inbox' && !isUuid(id))) return deny();
    const db = supabaseAdmin();
    let account: string,
      actor: string,
      providerId: string | null = null,
      person: string | null = null;
    if (provider) {
      if (!['inbox', 'accepted', 'declined', 'options'].includes(action)) return deny();
      const write = ['accepted', 'declined'].includes(action);
      const { authorization } = await requireOperator(request, write);
      const ctx = await resolveProviderExperience(db, authorization);
      if (
        !ctx.providerId ||
        !ctx.entitlements.digitalClinic ||
        !ctx.permissions.includes('operations:read') ||
        (write && !ctx.permissions.includes('operations:write'))
      )
        return deny();
      account = authorization.accountId;
      actor = authorization.userId;
      providerId = ctx.providerId;
    } else {
      if (
        !['options', 'send', 'withdraw'].includes(action) ||
        (action === 'send' && (!isUuid(target) || consent !== true))
      )
        return deny();
      const seeker = await requireAuthenticatedSeeker();
      account = seeker.accountId;
      actor = seeker.authUserId;
      person = seeker.personId;
    }
    const { data, error } = await db.rpc('wm_referral_transfer', {
      p_account: account,
      p_actor: actor,
      p_provider: providerId,
      p_person: person,
      p_id: action === 'inbox' ? null : id,
      p_target: action === 'send' ? target : null,
      p_action: action,
    });
    if (error || !data) return deny();
    return Response.json(data, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch {
    return deny();
  }
}
