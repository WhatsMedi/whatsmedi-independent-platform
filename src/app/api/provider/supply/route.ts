import {
  requireOperator,
  checkBodyAccount,
  operationError,
} from '@/whatsmedi/operations/auth';
import { manageSupply } from '@/whatsmedi/carenetwork/service';
export async function POST(request: Request) {
  try {
    const actor = await requireOperator(request);
    const body = await request.json();
    checkBodyAccount(body, actor.authorization.accountId);
    return Response.json(
      await manageSupply(
        actor.db,
        actor.authorization,
        request.headers.get('idempotency-key') ?? '',
        body.operation,
        body.input
      )
    );
  } catch (error) {
    return operationError(error);
  }
}
