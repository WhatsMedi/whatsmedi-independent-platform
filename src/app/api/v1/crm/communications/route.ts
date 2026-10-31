import {
  requireOperator,
  checkBodyAccount,
  operationError,
} from '@/whatsmedi/operations/auth';
import { sendJourneyCommunication } from '@/whatsmedi/operations/communication';
import { badRequest, ok } from '@/lib/api/v1/respond';
export async function POST(request: Request) {
  try {
    const actor = await requireOperator(request);
    const body = await request.json();
    checkBodyAccount(body, actor.authorization.accountId);
    if (
      typeof body.journeyId !== 'string' ||
      typeof body.communicationId !== 'string'
    )
      throw badRequest('Journey and communication required');
    return ok(
      await sendJourneyCommunication(
        actor.db,
        actor.authorization,
        body.journeyId,
        body.communicationId
      )
    );
  } catch (error) {
    return operationError(error);
  }
}
