import { checkRateLimit } from '@/lib/rate-limit';
import { boundedBody } from '@/whatsmedi/pharmacy/request-body';
import { requireSameOrigin } from '@/whatsmedi/pharmacy/programme';
import { credentialDocumentAccess, uploadCredentialDocument } from '@/whatsmedi/operations/provider-activation';
import { providerCredentialStorage } from '@/whatsmedi/operations/provider-credential-storage';
import { OperationalError } from '@/whatsmedi/operations/service';
import { operationError, requireOperator } from '@/whatsmedi/operations/auth';

export const runtime = 'nodejs';
const MAX_MULTIPART_BYTES = 5_300_000;

function safeFailure(error: unknown) {
  if (error instanceof OperationalError && error.code === 'P0001')
    return Response.json({ error: { code: 'storage_unavailable', message: 'Private credential storage is not configured for this development environment.' } }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  if ((error as { code?: string }).code === '413')
    return Response.json({ error: { code: 'file_too_large', message: 'Files must be 5 MB or smaller.' } }, { status: 413, headers: { 'Cache-Control': 'no-store' } });
  return operationError(error);
}

export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    const actor = await requireOperator(request);
    const rate = await checkRateLimit(`provider-credential-upload:${actor.authorization.accountId}:${actor.authorization.userId}`, { limit: 10, windowMs: 60_000 });
    if (!rate.success) return Response.json({ error: { code: 'rate_limited', message: 'Too many uploads; try again shortly.' } }, { status: 429, headers: { 'Cache-Control': 'no-store' } });
    const bytesBody = await boundedBody(request, MAX_MULTIPART_BYTES);
    const form = await new Response(bytesBody as BodyInit, { headers: { 'Content-Type': request.headers.get('content-type') ?? '' } }).formData();
    const credentialType = form.get('credentialType');
    const file = form.get('file');
    if (typeof credentialType !== 'string' || !/^[a-z_]{3,80}$/.test(credentialType)) throw new OperationalError('Choose a valid required credential category', '22023');
    if (!(file instanceof File)) throw new OperationalError('Choose a PDF, PNG or JPEG file', '22023');
    // The original filename is intentionally not persisted or used in a storage key.
    const bytes = new Uint8Array(await file.arrayBuffer());
    const document = await uploadCredentialDocument(actor.db, actor.authorization, credentialType, bytes, file.type, providerCredentialStorage());
    return Response.json({ data: document }, { status: 201, headers: { 'Cache-Control': 'no-store' } });
  } catch (error) { return safeFailure(error); }
}

/** Streams an authorized private object; no public or signed storage URL is exposed. */
export async function GET(request: Request) {
  try {
    const actor = await requireOperator(request, false);
    const url = new URL(request.url);
    const id = url.searchParams.get('documentId');
    if (!id) throw new OperationalError('Credential document required', '22023');
    const reviewer = url.searchParams.get('review') === '1';
    const rate = await checkRateLimit(`provider-credential-access:${actor.authorization.accountId}:${actor.authorization.userId}`, { limit: 60, windowMs: 60_000 });
    if (!rate.success) return Response.json({ error: { code: 'rate_limited', message: 'Too many document requests; try again shortly.' } }, { status: 429, headers: { 'Cache-Control': 'no-store' } });
    const document = await credentialDocumentAccess(actor.db, actor.authorization, id, reviewer);
    const bytes = await providerCredentialStorage().download(document.storage_key);
    return new Response(bytes as unknown as BodyInit, { headers: { 'Content-Type': document.mime, 'Content-Disposition': 'inline; filename="credential"', 'Cache-Control': 'no-store, private', 'Pragma': 'no-cache', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff' } });
  } catch (error) { return safeFailure(error); }
}
