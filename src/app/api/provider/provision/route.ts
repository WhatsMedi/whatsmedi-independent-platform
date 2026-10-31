import { badRequest, ok } from '@/lib/api/v1/respond';
import { signupProvider } from '@/whatsmedi/operations/provider-signup';
import {
  checkBodyAccount,
  operationError,
  requireOperator,
} from '@/whatsmedi/operations/auth';
export async function POST(request: Request) {
  try {
    const actor = await requireOperator(request);
    const body = await request.json();
    checkBodyAccount(body, actor.authorization.accountId);
    const key = request.headers.get('idempotency-key');
    if (!key) throw badRequest('Idempotency-Key required');
    return ok(
      await signupProvider(actor.db, actor.authorization, key, {
        displayName: body.displayName,
        organisationName: body.organisationName,
        clinicName: body.clinicName,
        providerType: body.providerType,
        channel: body.channel,
        referralReference: body.referralReference,
      })
    );
  } catch (error) {
    return operationError(error);
  }
}
