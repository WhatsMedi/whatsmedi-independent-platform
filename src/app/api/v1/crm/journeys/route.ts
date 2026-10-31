import { badRequest, ok } from '@/lib/api/v1/respond';
import {
  requireOperator,
  checkBodyAccount,
  operationError,
} from '@/whatsmedi/operations/auth';
import {
  operate,
  patient360,
  type Operation,
} from '@/whatsmedi/operations/service';

const operations: Operation[] = [
  'entry',
  'consent',
  'revoke',
  'transition',
  'communicate',
  'service',
];
export async function POST(request: Request) {
  try {
    const actor = await requireOperator(request);
    const body = await request.json();
    checkBodyAccount(body, actor.authorization.accountId);
    if (
      !operations.includes(body.operation) ||
      !body.payload ||
      typeof body.payload !== 'object'
    )
      throw badRequest('Valid operation and payload required');
    const key = request.headers.get('idempotency-key');
    if (!key) throw badRequest('Idempotency-Key required');
    return ok(
      await operate(
        actor.db,
        actor.authorization,
        key,
        body.operation,
        body.payload
      )
    );
  } catch (error) {
    return operationError(error);
  }
}
export async function GET(request: Request) {
  try {
    const actor = await requireOperator(request, false);
    const personId = new URL(request.url).searchParams.get('personId');
    if (!personId) throw badRequest('personId required');
    return ok(await patient360(actor.db, actor.authorization, personId));
  } catch (error) {
    return operationError(error);
  }
}
