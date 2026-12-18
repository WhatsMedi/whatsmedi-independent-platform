import { badRequest, forbidden, rateLimited, ApiError } from '@/lib/api/v1/respond';
import { checkRateLimit } from '@/lib/rate-limit';
import { requireOperator, operationError } from '@/whatsmedi/operations/auth';
import { OperationalError } from '@/whatsmedi/operations/service';
import { boundedBody } from '@/whatsmedi/pharmacy/request-body';
import { approvedPublicFields } from '@/whatsmedi/provider-experience/public-presence-policy';

import { validateProfileDetails } from '@/whatsmedi/provider-experience/profile-detail-contract';

export const runtime = 'nodejs';
const headers = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const states = ['draft', 'consented', 'approved', 'withdrawn'];

function guard(request: Request) {
  // Candidate SQL is outside the deployment migration chain. Production builds
  // cannot activate this endpoint, even if the development flag is set.
  if (process.env.NODE_ENV === 'production' || process.env.WHATSMEDI_ENABLE_PUBLICATION_CANDIDATE !== 'true')
    throw new ApiError('not_found', 'Publication preparation unavailable', 404);
  if (request.headers.has('authorization'))
    throw forbidden('Publication preparation requires a browser session');
}

async function actorFor(request: Request, write: boolean) {
  const actor = await requireOperator(request, write);
  if (!['owner', 'admin'].includes(actor.authorization.role)) throw forbidden('Publication role required');
  const rate = await checkRateLimit('provider-publication:' + actor.authorization.accountId + ':' + actor.authorization.userId, { limit: write ? 20 : 60, windowMs: 60_000 });
  if (!rate.success) throw rateLimited(rate);
  return actor;
}

function failure(error: unknown) {
  if ((error as {code?: string})?.code === '413')
    return Response.json({error:{code:'request_too_large',message:'Publication request too large'}},{status:413,headers});
  const response = operationError(error);
  response.headers.set('Cache-Control', headers['Cache-Control']);
  response.headers.set('X-Content-Type-Options', headers['X-Content-Type-Options']);
  return response;
}

function providerResource(value: unknown): string {
  if (typeof value !== 'string' || !uuid.test(value)) throw badRequest('Malformed provider resource');
  return value;
}

function draftState(value: unknown, allowEmpty = false) {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new OperationalError('Publication response unavailable', 'P0001');
  const row = value as Record<string,unknown>;
  if (typeof row.revision !== 'number' || !Number.isSafeInteger(row.revision) ||
      row.revision < 1 || !states.includes(String(row.state)) ||
      (!allowEmpty && row.publicListingEnabled !== false))
    throw new OperationalError('Publication response unavailable', 'P0001');
  return {revision: row.revision, state: String(row.state), publicListingEnabled: false as const};
}

export async function GET(request: Request) {
  try {
    guard(request);
    const query = new URL(request.url).searchParams;
    if ([...query.keys()].some(key=>key !== 'providerId') || query.getAll('providerId').length !== 1)
      throw badRequest('One provider resource required');
    const providerId = providerResource(query.get('providerId'));
    const {db,authorization} = await actorFor(request,false);
    // A reviewer may select an account-local resource; neither account nor
    // acting identity is taken from the URL/body. SQL independently checks writes.
    const owned = await db.from('whatsmedi_providers').select('id,user_id')
      .eq('account_id',authorization.accountId).eq('id',providerId).maybeSingle();
    if (owned.error || !owned.data || typeof owned.data.user_id !== 'string' || !uuid.test(owned.data.user_id)) throw forbidden('Provider unavailable in this account');
    const mode = owned.data.user_id === authorization.userId ? 'owner' : 'reviewer';
    const result = await db.from('whatsmedi_provider_publication_drafts')
      .select('revision,state,display_name,provider_type,details')
      .eq('account_id',authorization.accountId).eq('provider_id',providerId).maybeSingle();
    if (result.error) throw new OperationalError('Publication storage unavailable','P0001');
    if (!result.data) return Response.json({data:{revision:0,state:'not_started',mode,publicListingEnabled:false}}, {headers});
    const fields = approvedPublicFields({displayName:result.data.display_name,providerType:result.data.provider_type});
    if (!fields) throw new OperationalError('Publication draft unavailable','P0001');
    const details = validateProfileDetails(result.data.details ?? {});
    if (!details) throw new OperationalError('Publication draft unavailable','P0001');
    return Response.json({data:{...draftState(result.data,true),mode,fields,...(Object.keys(details).length ? {details} : {})}}, {headers});
  } catch (error) { return failure(error); }
}

export async function POST(request: Request) {
  try {
    guard(request);
    if (request.headers.get('origin') !== new URL(request.url).origin) throw forbidden('Same-origin request required');
    if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json')
      throw badRequest('JSON publication command required');
    const {db,authorization} = await actorFor(request,true);
    const input: unknown = JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await boundedBody(request,4096)));
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw badRequest('Publication command required');
    const body = input as Record<string,unknown>;
    if (Object.keys(body).some(key => !['providerId','action','expectedRevision','displayName','details'].includes(key)))
      throw badRequest('Unexpected publication command fields');
    const providerId = providerResource(body.providerId);
    const action = body.action;
    const revision = body.expectedRevision;
    if (action !== 'save' && action !== 'consent' && action !== 'approve' && action !== 'withdraw')
      throw badRequest('Unsupported publication action');
    if (typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 0 || revision >= 2147483647)
      throw badRequest('Invalid publication revision');
    if (action === 'save' ? !approvedPublicFields({displayName:body.displayName,providerType:'DOCTOR'}) : 'displayName' in body)
      throw badRequest('Invalid publication fields');
    const details = 'details' in body ? validateProfileDetails(body.details) : undefined;
    if (details === null || (action !== 'save' && details !== undefined)) throw badRequest('Invalid publication details');
    const result = await db.rpc('whatsmedi_prepare_provider_publication',{
      p_account:authorization.accountId,p_actor:authorization.userId,p_provider:providerId,
      p_action:action,p_expected_revision:revision,p_display_name:action === 'save' ? body.displayName : null,
      ...(details === undefined ? {} : {p_details:details}),
    });
    if (result.error) throw new OperationalError(result.error.message,result.error.code ?? 'P0001');
    const data = draftState(result.data);
    const expectedState = {save:'draft',consent:'consented',approve:'approved',withdraw:'withdrawn'}[action];
    const expectedRevision = revision + (action === 'save' || action === 'withdraw' ? 1 : 0);
    if (data.state !== expectedState || data.revision !== expectedRevision)
      throw new OperationalError('Publication result requires reconciliation','P0001');
    return Response.json({data},{headers});
  } catch (error) { return failure(error); }
}
