import { requireApiKey } from '@/lib/auth/api-context';
import {
  requireRole,
  UnauthorizedError,
  ForbiddenError,
} from '@/lib/auth/account';
import type { AccountRole } from '@/lib/auth/roles';
import { supabaseAdmin } from '@/lib/flows/admin-client';
import {
  ApiError,
  badRequest,
  forbidden,
  toApiErrorResponse,
} from '@/lib/api/v1/respond';
import { authorizeAccountAccess } from './account-authorization';
import { OperationalError } from './service';

const accountUuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** CRM machine access is both scoped and attributable to a current account member. */
export async function requireOperator(request: Request, write = true) {
  const minimumRole: AccountRole = 'agent';
  if (request.headers.has('authorization')) {
    const ctx = await requireApiKey(request, write ? 'crm:write' : 'crm:read');
    if (!ctx.createdBy) throw forbidden('Account member required');
    const authorization = await authorizeAccountAccess(ctx.supabase, {
      userId: ctx.createdBy,
      requestedAccountId: ctx.accountId,
      minimumRole,
    });
    return { db: ctx.supabase, authorization };
  }
  const ctx = await requireRole(minimumRole);
  const db = supabaseAdmin();
  const authorization = await authorizeAccountAccess(db, {
    userId: ctx.userId,
    requestedAccountId: ctx.accountId,
    minimumRole,
  });
  return { db, authorization };
}
export function checkBodyAccount(
  body: Record<string, unknown>,
  accountId: string
) {
  for (const key of ['accountId', 'account_id'] as const) {
    if (body[key] === undefined) continue;
    if (typeof body[key] !== 'string' || !accountUuid.test(body[key]))
      throw badRequest('Malformed account context');
    if (body[key] !== accountId) throw forbidden('Cross-account access denied');
  }
}
export function operationError(error: unknown) {
  if (error instanceof UnauthorizedError || error instanceof ForbiddenError)
    return toApiErrorResponse(
      new ApiError(
        error.status === 401 ? 'unauthorized' : 'forbidden',
        error.message,
        error.status
      )
    );
  if (error instanceof SyntaxError)
    return toApiErrorResponse(badRequest('Invalid JSON'));
  if (error instanceof OperationalError) {
    const status =
      error.code === '42501'
        ? 403
        : error.code === '23505'
          ? 409
          : ['22023', '22P02', '23502', '23503', '23514'].includes(error.code)
            ? 400
            : 500;
    return Response.json(
      {
        error: {
          code: 'operation_rejected',
          message:
            status === 500 ? 'Operational storage unavailable' : error.message,
        },
      },
      { status }
    );
  }
  return toApiErrorResponse(error);
}
