import { badRequest, ok } from '@/lib/api/v1/respond';
import { checkBodyAccount, operationError, requireOperator } from '@/whatsmedi/operations/auth';
import {
  independentVerificationQueue,
  decideProviderVerification,
  reviewerCredentialQueue,
  reviewCredentialDocument,
} from '@/whatsmedi/operations/provider-activation';

export async function GET(request: Request) {
  try {
    const actor = await requireOperator(request, false);
    if (new URL(request.url).searchParams.get('view') === 'verification') {
      return Response.json(
        { data: await independentVerificationQueue(actor.db, actor.authorization) },
        { headers: { 'Cache-Control': 'private, no-store' } }
      );
    }
    const queue = await reviewerCredentialQueue(actor.db, actor.authorization);
    const response = ok(
      queue.map(({ id, provider_id, credential_type, status, submitted_at, reviewer_reason }) => ({
        id,
        provider_id,
        credential_type,
        status,
        submitted_at,
        reviewer_reason,
      }))
    );
    response.headers.set('Cache-Control', 'private, no-store');
    return response;
  } catch (error) {
    return operationError(error);
  }
}

export async function POST(request: Request) {
  try {
    if (
      !request.headers.has('authorization') &&
      request.headers.get('origin') !== new URL(request.url).origin
    )
      return Response.json(
        { error: { message: 'Use the signed-in review page.' } },
        { status: 403 }
      );
    const actor = await requireOperator(request);
    const body = await request.json();
    if (!body || typeof body !== 'object' || Array.isArray(body))
      throw badRequest('Review details required');
    checkBodyAccount(body, actor.authorization.accountId);
    if (typeof body.reason !== 'string' || !body.reason.trim() || body.reason.length > 500)
      throw badRequest('Give a review reason of up to 500 characters');
    if (body.action === 'verify_provider' || body.action === 'suspend_provider') {
      if (typeof body.providerId !== 'string' || typeof body.reason !== 'string')
        throw badRequest('Provider and reason required');
      return ok(
        await decideProviderVerification(
          actor.db,
          actor.authorization,
          body.providerId,
          body.action === 'verify_provider' ? 'verify' : 'suspend',
          body.reason
        )
      );
    }
    if (!['approve', 'reject', 'request_correction'].includes(body.decision))
      throw badRequest('Unknown credential decision');
    if (typeof body.documentId !== 'string' || typeof body.reason !== 'string')
      throw badRequest('Document and reason required');
    return ok(
      await reviewCredentialDocument(
        actor.db,
        actor.authorization,
        body.documentId,
        body.decision,
        body.reason
      )
    );
  } catch (error) {
    return operationError(error);
  }
}
