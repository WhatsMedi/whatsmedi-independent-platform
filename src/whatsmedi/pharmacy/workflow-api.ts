import type { SupabaseClient } from '@supabase/supabase-js';
import { authorizePharmacy, PersistentPharmacyService } from './persistent-service';
import type { PharmacyOperation } from './persistent-service';
import { boundedBody } from './request-body';
import { requireSameOrigin, BridgeError, isUuid } from '../pharmacy-bridge/authority';

type Clients = { session: SupabaseClient; server: SupabaseClient };
const operations = new Set(['consent', 'create', 'request', 'quote', 'approve', 'convert', 'order', 'reorder', 'reorder-evidence', 'profile', 'support']);
const privateOverrides = new Set(['actorId', 'accountId', 'role', '_serverAal', 'assuranceLevel']);
export function createWorkflowHandler(resolve: (request: Request) => Promise<Clients>, securityReady: () => Promise<boolean>) {
  return async (request: Request) => {
    try {
      requireSameOrigin(request);
      if (!await securityReady()) return Response.json({ error: 'Native security and release prerequisites are not accepted' }, { status: 503 });
      const body = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(await boundedBody(request, 100_000)));
      const key = request.headers.get('Idempotency-Key') ?? '';
      if (!body || typeof body !== 'object' || !operations.has(body.operation) || !isUuid(body.pharmacyId) || key.length < 8 || key.length > 180 || !body.payload || typeof body.payload !== 'object' || Array.isArray(body.payload)) {
        return Response.json({ error: 'Invalid workflow command' }, { status: 400 });
      }
      if (Object.keys(body).some(k => !['pharmacyId', 'operation', 'payload'].includes(k)) || Object.keys(body.payload).some(k => privateOverrides.has(k))) {
        return Response.json({ error: 'Caller authority overrides are forbidden' }, { status: 403 });
      }
      const clients = await resolve(request);
      const authorization = await authorizePharmacy(clients.session, clients.server, body.pharmacyId);
      const result = await new PersistentPharmacyService(clients.server).execute(authorization, key, body.operation as PharmacyOperation, body.payload);
      return Response.json({ data: result }, { headers: { 'Cache-Control': 'no-store' } });
    } catch (e) {
      const code = (e as { code?: string }).code;
      const status = e instanceof BridgeError ? e.status : code === '401' ? 401 : code === '42501' ? 403 : code === '23505' ? 409 : code === '413' ? 413 : e instanceof SyntaxError || e instanceof TypeError || ['22023', '22P02', '23514'].includes(code ?? '') ? 400 : 503;
      return Response.json({ error: status === 503 ? 'Pharmacy workflow unavailable' : 'Workflow request denied' }, { status, headers: { 'Cache-Control': 'no-store' } });
    }
  };
}
