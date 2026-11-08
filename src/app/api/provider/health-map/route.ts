import { requireOperator, operationError } from '@/whatsmedi/operations/auth';
import { readOperationalHealthMap } from '@/whatsmedi/health-os/operational-health-map';
import { forbidden, badRequest } from '@/lib/api/v1/respond';

export async function GET(request: Request) {
  const headers = { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow' };
  try {
    if (request.headers.has('authorization')) throw forbidden('Authenticated browser session required');
    const { db, authorization } = await requireOperator(request, false);
    if (new URL(request.url).search) throw badRequest('HealthMap uses your current account; custom filters are not supported');
    return Response.json({ data: await readOperationalHealthMap(db, authorization) }, { headers });
  } catch (error) {
    const response = operationError(error);
    for (const [key, value] of Object.entries(headers)) response.headers.set(key, value);
    return response;
  }
}
