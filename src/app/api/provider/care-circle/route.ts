import { badRequest, ok } from '@/lib/api/v1/respond';
import { checkBodyAccount, operationError, requireOperator } from '@/whatsmedi/operations/auth';
import { careCircleStatus, createCareCircle, decideCareCircleInvitation, inviteToCareCircle, leaveCareCircle, revokeCareCircleMember } from '@/whatsmedi/operations/carecircle';

export async function GET(request: Request) {
  try { const actor = await requireOperator(request, false); return ok(await careCircleStatus(actor.db, actor.authorization)); }
  catch (error) { return operationError(error); }
}

export async function POST(request: Request) {
  try {
    const actor = await requireOperator(request);
    const body = await request.json(); checkBodyAccount(body, actor.authorization.accountId);
    if (body.action === 'create') return ok(await createCareCircle(actor.db, actor.authorization, body));
    if (body.action === 'invite') return ok(await inviteToCareCircle(actor.db, actor.authorization, body.careCircleId, body.providerId));
    if (body.action === 'decide') return ok(await decideCareCircleInvitation(actor.db, actor.authorization, body.invitationId, body.decision, body.reason));
    if (body.action === 'leave') return ok(await leaveCareCircle(actor.db, actor.authorization, body.careCircleId));
    if (body.action === 'revoke') return ok(await revokeCareCircleMember(actor.db, actor.authorization, body.careCircleId, body.providerId));
    throw badRequest('Unknown CareCircle action');
  } catch (error) { return operationError(error); }
}
