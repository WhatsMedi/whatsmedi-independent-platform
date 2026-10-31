import {
  requireOperator,
  checkBodyAccount,
  operationError,
} from '@/whatsmedi/operations/auth';
import {
  providerInbox,
  providerDecision,
} from '@/whatsmedi/carenetwork/service';
export async function GET(request: Request) {
  try {
    const actor = await requireOperator(request, false);
    return Response.json(
      await providerInbox(
        actor.db,
        actor.authorization,
        new URL(request.url).searchParams.get('providerId') ?? ''
      )
    );
  } catch (error) {
    return operationError(error);
  }
}
export async function POST(request: Request) {
  try {
    const actor = await requireOperator(request);
    const body = await request.json();
    checkBodyAccount(body, actor.authorization.accountId);
    return Response.json(
      await providerDecision(actor.db, actor.authorization, {
        requestId: body.requestId,
        version: body.version,
        state: body.state,
        evidence: body.evidence,
        key: request.headers.get('idempotency-key') ?? '',
      })
    );
  } catch (error) {
    return operationError(error);
  }
}
