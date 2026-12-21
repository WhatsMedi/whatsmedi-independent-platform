import { requireOperator } from '@/whatsmedi/operations/auth';
import { requireAuthenticatedSeeker } from '@/lib/auth/seeker';
import { supabaseAdmin } from '@/lib/flows/admin-client';
import { resolveProviderExperience } from '@/whatsmedi/provider-experience/service';
import { providerInbox } from '@/whatsmedi/carenetwork/service';
import { REFERRAL_ROUTE_POLICY } from '@/whatsmedi/carenetwork/provider-referral-journey';
import { isUuid } from '@/whatsmedi/pharmacy-bridge/authority';
const denied = () => Response.json({ error: 'Referral unavailable' }, { status: 403 });
export async function POST(request: Request) {
  try {
    if (
      request.headers.has('authorization') ||
      request.headers.get('origin') !==
        new URL(process.env.NEXT_PUBLIC_SITE_URL || request.url).origin
    )
      return denied();
    const { id, action, provider, category } = await request.json();
    if (!isUuid(id) || typeof provider !== 'boolean') return denied();
    let account: string,
      actor: string,
      providerId: string | null = null,
      person: string | null = null,
      choices: string[] = [];
    const db = supabaseAdmin();
    if (provider) {
      if (!['read', 'suggest'].includes(action)) return denied();
      const { authorization } = await requireOperator(request, action === 'suggest');
      const ctx = await resolveProviderExperience(db, authorization);
      if (
        !ctx.providerId ||
        !ctx.entitlements.digitalClinic ||
        !ctx.permissions.includes('operations:read') ||
        !ctx.permissions.includes('operations:write')
      )
        return denied();
      const inbox = await providerInbox(db, authorization, ctx.providerId);
      if (
        !inbox.some((row) => row.requestId === id && ['accepted', 'completed'].includes(row.state))
      )
        return denied();
      choices = REFERRAL_ROUTE_POLICY.filter(([source]) => source === ctx.providerType).map(
        ([, target]) => target
      );
      if (action === 'suggest' && !choices.includes(category)) return denied();
      account = authorization.accountId;
      actor = authorization.userId;
      providerId = ctx.providerId;
    } else {
      if (!['read', 'interested', 'declined'].includes(action)) return denied();
      const seeker = await requireAuthenticatedSeeker();
      account = seeker.accountId;
      actor = seeker.authUserId;
      person = seeker.personId;
    }
    const { data, error } = await db.rpc('whatsmedi_referral_suggestion', {
      p_account: account,
      p_actor: actor,
      p_provider: providerId,
      p_person: person,
      p_request: id,
      p_action: action,
      p_category: action === 'suggest' ? category : null,
    });
    if (error || !data)
      return Response.json({ error: 'Referral could not be loaded' }, { status: 503 });
    return Response.json(
      { choices, state: data.state, category: data.category },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );
  } catch {
    return denied();
  }
}
