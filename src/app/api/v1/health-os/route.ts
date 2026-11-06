import {
  requireOperator,
  checkBodyAccount,
  operationError,
} from '@/whatsmedi/operations/auth';
import { HealthOSError, HealthOSService } from '@/whatsmedi/health-os/service';
import { SupabaseHealthOSRepository } from '@/whatsmedi/health-os/supabase-repository';
import type { HealthOSCommand } from '@/whatsmedi/health-os/types';
import type { PersonId } from '@/whatsmedi/identity/types';

function failure(error: unknown) {
  if (!(error instanceof HealthOSError)) return operationError(error);
  const status =
    error.code === '42501'
      ? 403
      : ['23505', '55000'].includes(error.code)
        ? 409
        : ['22023', '22P02', '23502', '23503', '23514'].includes(error.code)
          ? 400
          : 503;
  return Response.json(
    {
      error: {
        code: 'health_os_rejected',
        message:
          status === 503
            ? 'Health OS storage unavailable'
            : 'Health OS request rejected',
      },
    },
    { status, headers: { 'Cache-Control': 'no-store' } }
  );
}
export async function GET(request: Request) {
  try {
    const { db, authorization } = await requireOperator(request, false);
    const personId = new URL(request.url).searchParams.get(
      'personId'
    ) as PersonId;
    const data = await new HealthOSService(
      new SupabaseHealthOSRepository(db)
    ).reconstruct(authorization, personId, 'care_coordination');
    return Response.json(
      { data },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    return failure(error);
  }
}
export async function POST(request: Request) {
  try {
    const { db, authorization } = await requireOperator(request, true);
    const body = await request.json();
    if (!body || typeof body !== 'object' || Array.isArray(body))
      throw new HealthOSError('Command required', '22023');
    checkBodyAccount(body, authorization.accountId);
    // `document_extracted` is reserved for a future private, document-linked
    // extraction boundary. This generic operator endpoint has no immutable
    // source-page, storage, or extractor provenance to substantiate that
    // claim, so accepting it here would let a caller forge clinical origin.
    if ((body as { source?: unknown }).source === 'document_extracted')
      throw new HealthOSError(
        'Document extraction requires the dedicated provenance boundary',
        '22023'
      );
    const data = await new HealthOSService(
      new SupabaseHealthOSRepository(db)
    ).record(authorization, body as HealthOSCommand);
    return Response.json(
      { data },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    return failure(error);
  }
}
