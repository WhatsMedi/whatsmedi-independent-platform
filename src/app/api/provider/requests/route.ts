import {
  requireOperator,
  checkBodyAccount,
  operationError,
} from '@/whatsmedi/operations/auth';
import { badRequest, forbidden } from '@/lib/api/v1/respond';
import {
  providerInbox,
  providerRequestAction,
  PROVIDER_REQUEST_ACTIONS,
} from '@/whatsmedi/carenetwork/service';
import type {
  ProviderRequestAction,
  ProviderState,
} from '@/whatsmedi/carenetwork/service';
import { publishGate5ProviderActionToSeeker } from '@/whatsmedi/carenetwork/seeker-return-supabase';
import { OperationalError } from '@/whatsmedi/operations/service';
import { resolveProviderExperience } from '@/whatsmedi/provider-experience/service';

const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function actionInput(body: unknown, idempotencyKey: string) {
  if (!body || typeof body !== 'object' || Array.isArray(body))
    throw badRequest('Provider decision must be an object');
  const input = body as Record<string, unknown>;
  if (
    'providerId' in input ||
    'provider_id' in input ||
    'providerType' in input ||
    'provider_type' in input
  )
    throw badRequest('Provider identity and category are server-derived');
  if (typeof input.requestId !== 'string' || !uuid.test(input.requestId))
    throw badRequest('Malformed provider request');
  const version = input.version;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1)
    throw badRequest('Malformed provider request version');
  const legacyAction =
    input.state === 'accepted' ? 'ACCEPT' : input.state === 'rejected' ? 'REJECT' : null;
  if (
    input.action !== undefined &&
    (typeof input.action !== 'string' ||
      !(PROVIDER_REQUEST_ACTIONS as readonly string[]).includes(input.action))
  )
    throw badRequest('A supported provider action is required');
  const action =
    typeof input.action === 'string' &&
    (PROVIDER_REQUEST_ACTIONS as readonly string[]).includes(input.action)
      ? (input.action as ProviderRequestAction)
      : legacyAction;
  if (!action)
    throw badRequest('A supported provider action is required');
  if (input.action !== undefined && input.state !== undefined && legacyAction !== action)
    throw badRequest('Provider action and state conflict');
  if (typeof input.evidence !== 'string' || !input.evidence.trim())
    throw badRequest('Decision evidence is required');
  if (!idempotencyKey || idempotencyKey.length > 200)
    throw badRequest('Idempotency key is required');
  let payload: Record<string, string> = {};
  if (action === 'REQUEST_CLARIFICATION') {
    const clarification = input.clarification;
    if (
      !clarification ||
      typeof clarification !== 'object' ||
      Array.isArray(clarification) ||
      Object.keys(clarification as Record<string, unknown>).some((key) => key !== 'question') ||
      typeof (clarification as Record<string, unknown>).question !== 'string' ||
      !(clarification as Record<string, string>).question.trim()
    )
      throw badRequest('A structured clarification question is required');
    payload = { question: (clarification as Record<string, string>).question.trim() };
  } else if (action === 'UPDATE_STATUS') {
    if (input.status !== 'CANCELLED' && input.status !== 'FAILED')
      throw badRequest('An approved terminal status is required');
    payload = { status: input.status.toLowerCase() };
  } else if (input.clarification !== undefined || input.status !== undefined) {
    throw badRequest('This provider action accepts no status or clarification payload');
  }
  return {
    requestId: input.requestId,
    version,
    action,
    evidence: input.evidence.trim(),
    payload,
    key: idempotencyKey,
  };
}

function actionReturn(input: unknown): {
  requestId: string;
  state: ProviderState;
  version: number;
} {
  if (!input || typeof input !== 'object' || Array.isArray(input))
    throw new OperationalError('Provider decision result unavailable', 'P0001');
  const result = input as Record<string, unknown>;
  if (
    typeof result.requestId !== 'string' ||
    !uuid.test(result.requestId) ||
    !['reserved', 'accepted', 'rejected', 'cancelled', 'failed', 'completed'].includes(
      String(result.state)
    ) ||
    typeof result.version !== 'number' ||
    !Number.isInteger(result.version) ||
    result.version < 1
  )
    throw new OperationalError('Provider decision result unavailable', 'P0001');
  return {
    requestId: result.requestId,
    state: result.state as ProviderState,
    version: result.version,
  };
}

async function currentProviderContext(
  db: Awaited<ReturnType<typeof requireOperator>>['db'],
  authorization: Awaited<ReturnType<typeof requireOperator>>['authorization']
) {
  const context = await resolveProviderExperience(db, authorization);
  if (!context.providerId || !context.entitlements.digitalClinic || !context.permissions.includes('operations:read'))
    throw forbidden('Current provider identity and operations access required');
  return context;
}

export async function GET(request: Request) {
  try {
    if (request.headers.has('authorization'))
      throw forbidden('Provider request actions require an authenticated browser session');
    const actor = await requireOperator(request, false);
    const context = await currentProviderContext(actor.db, actor.authorization);
    return Response.json(
      await providerInbox(
        actor.db,
        actor.authorization,
        context.providerId!
      )
    );
  } catch (error) {
    return operationError(error);
  }
}
export async function POST(request: Request) {
  try {
    if (request.headers.has('authorization'))
      throw forbidden('Provider request actions require an authenticated browser session');
    if (request.headers.get('origin') !== new URL(request.url).origin)
      throw forbidden('Use the signed-in provider workspace');
    const actor = await requireOperator(request);
    const body: unknown = await request.json();
    if (!body || typeof body !== 'object' || Array.isArray(body))
      throw badRequest('Provider decision must be an object');
    const input = body as Record<string, unknown>;
    checkBodyAccount(input, actor.authorization.accountId);
    const context = await currentProviderContext(actor.db, actor.authorization);
    if (!context.permissions.includes('operations:write'))
      throw forbidden('Provider request permission required');
    const parsed = actionInput(input, request.headers.get('idempotency-key') ?? '');
    const result = await providerRequestAction(
      actor.db,
      actor.authorization,
      parsed
    );
    // The RPC commits authority first. A return-projection failure is retryable;
    // replaying the same key returns the exact durable action result.
    await publishGate5ProviderActionToSeeker(actor.db, actionReturn(result));
    return Response.json(result);
  } catch (error) {
    return operationError(error);
  }
}
