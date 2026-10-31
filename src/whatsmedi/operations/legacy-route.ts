import { requireOperator, checkBodyAccount, operationError } from './auth';
import { OperationalError } from './service';
export async function legacyCrmTransaction(request: Request, kind: string) {
  try {
    const actor = await requireOperator(request);
    const body = await request.json();
    checkBodyAccount(body, actor.authorization.accountId);
    const { data, error } = await actor.db.rpc('whatsmedi_crm_transaction', {
      p_account: actor.authorization.accountId,
      p_actor: actor.authorization.userId,
      p_kind: kind,
      p_body: body,
    });
    if (error) throw new OperationalError(error.message, error.code);
    return Response.json(data, { status: 201 });
  } catch (error) {
    return operationError(error);
  }
}
