import { badRequest, ok } from '@/lib/api/v1/respond';
import { providerActivationStatus, beginProviderActivation, setProviderPaused } from '@/whatsmedi/operations/provider-activation';
import { checkBodyAccount, operationError, requireOperator } from '@/whatsmedi/operations/auth';

export async function GET(request: Request) {
  try {
    const actor = await requireOperator(request, false);
    return ok(await providerActivationStatus(actor.db, actor.authorization));
  } catch (error) { return operationError(error); }
}

export async function POST(request: Request) {
  try {
    const actor = await requireOperator(request);
    const body = await request.json();
    checkBodyAccount(body, actor.authorization.accountId);
    if (body.action === 'pause' || body.action === 'resume') return ok(await setProviderPaused(actor.db, actor.authorization, body.action === 'pause'));
    if (body.action !== 'begin') throw badRequest('Unknown activation action');
    const key = request.headers.get('idempotency-key');
    if (!key) throw badRequest('Idempotency-Key required');
    return ok(await beginProviderActivation(actor.db, actor.authorization, key, body));
  } catch (error) { return operationError(error); }
}
