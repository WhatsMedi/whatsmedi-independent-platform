import type { PersonId } from '@/whatsmedi/identity/types';
import { getCurrentAccount, toErrorResponse } from '@/lib/auth/account';
import { requireAuthenticatedSeeker } from '@/lib/auth/seeker';
import { supabaseAdmin } from '@/lib/flows/admin-client';
import { authorizeAccountAccess } from '@/whatsmedi/operations/account-authorization';
import {
  CaregiverAuthorityService,
  CaregiverAuthorityError,
} from '@/whatsmedi/health-os/caregiver-authority';
import { SupabaseCaregiverAuthorityRepository } from '@/whatsmedi/health-os/supabase-caregiver-authority-repository';
import { isUuid } from '@/whatsmedi/pharmacy-bridge/authority';
const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });
const deny = () => reply({ error: 'Family access unavailable' }, 403);
type Grant = {
  id: string;
  person_id: PersonId;
  grantor_user_id: string;
  caregiver_user_id: string;
  status: string;
  expires_at: string | null;
};
async function handle(request: Request) {
  try {
    const write = request.method === 'POST';
    if (
      write &&
      request.headers.get('origin') !==
        new URL(process.env.NEXT_PUBLIC_SITE_URL || request.url).origin
    )
      return deny();
    const ctx = await getCurrentAccount(),
      db = supabaseAdmin();
    const actor = await authorizeAccountAccess(db, {
      userId: ctx.userId,
      requestedAccountId: ctx.accountId,
      minimumRole: 'viewer',
    });
    const service = new CaregiverAuthorityService(new SupabaseCaregiverAuthorityRepository(db));
    const { data, error } = await db.rpc('whatsmedi_family_status_grants', {
      p_account: actor.accountId,
      p_actor: actor.userId,
    });
    if (error || !Array.isArray(data)) return reply({ error: 'Family service unavailable' }, 503);
    const grants = data as Grant[];
    if (!write)
      return reply({
        userId: actor.userId,
        owner: actor.role === 'owner',
        grants: grants.map((g) => ({
          id: g.id,
          incoming: g.caregiver_user_id === actor.userId,
          member: g.caregiver_user_id === actor.userId ? g.grantor_user_id : g.caregiver_user_id,
          status: g.expires_at && Date.parse(g.expires_at) <= Date.now() ? 'expired' : g.status,
          expires: g.expires_at,
        })),
      });
    const body = await request.json().catch(() => null);
    if (!body || !isUuid(body.key)) return deny();
    const commandKey = body.key;
    if (body.action === 'invite') {
      const seeker = await requireAuthenticatedSeeker();
      if (
        seeker.accountId !== actor.accountId ||
        seeker.authUserId !== actor.userId ||
        !isUuid(body.member) ||
        !Number.isSafeInteger(body.expiry) ||
        body.expiry <= Date.now() ||
        body.expiry > Date.now() + 31 * 86400000
      )
        return deny();
      await service.invite(actor, {
        commandKey,
        personId: seeker.personId as PersonId,
        caregiverUserId: body.member,
        permissions: ['VIEW_REQUEST_STATUS'],
        expiresAt: new Date(body.expiry).toISOString(),
      });
    } else {
      const grant = grants.find((g) => g.id === body.id);
      if (!grant) return deny();
      const input = { commandKey, grantId: grant.id, personId: grant.person_id };
      if (body.action === 'accept' && grant.caregiver_user_id === actor.userId)
        await service.accept(actor, input);
      else if (body.action === 'revoke' && grant.grantor_user_id === actor.userId)
        await service.revoke(actor, { ...input, reason: 'Sharing stopped by owner' });
      else if (
        body.action === 'read' &&
        grant.caregiver_user_id === actor.userId &&
        grant.status === 'active'
      ) {
        await service.assertScope(actor, grant.person_id, 'VIEW_REQUEST_STATUS');
        const rows = await db
          .from('whatsmedi_provider_requests')
          .select('state,updated_at')
          .eq('account_id', actor.accountId)
          .eq('person_id', grant.person_id)
          .order('updated_at', { ascending: false })
          .limit(20);
        if (rows.error) return deny();
        await service.assertScope(actor, grant.person_id, 'VIEW_REQUEST_STATUS');
        return reply({ rows: rows.data });
      } else return deny();
    }
    return reply({ ok: true });
  } catch (error) {
    if (error instanceof CaregiverAuthorityError) return deny();
    return toErrorResponse(error);
  }
}
export const GET = handle;
export const POST = handle;
