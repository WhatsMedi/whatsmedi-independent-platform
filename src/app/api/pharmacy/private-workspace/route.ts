import { requireRole, ForbiddenError, UnauthorizedError } from '@/lib/auth/account';
import { supabaseAdmin } from '@/lib/flows/admin-client';
import { authorizeAccountAccess } from '@/whatsmedi/operations/account-authorization';
import { providerActivationStatus } from '@/whatsmedi/operations/provider-activation';
import { projectPharmacyCredentials } from '@/whatsmedi/pharmacy-network/credential-readback';
import { SupabasePrivateDisclosureRepository } from '@/whatsmedi/pharmacy-network/supabase-private-disclosure-repository';
import { draftReadiness } from '@/whatsmedi/pharmacy-network/saved-disclosure-view';

export const runtime='nodejs';
export const dynamic='force-dynamic';
const reply=(status:number,body:unknown)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
function configured(){
  return process.env.VERCEL_ENV==='preview' &&
    process.env.WHATSMEDI_WPN_PRIVATE_DRAFTS_ENABLED==='true' &&
    process.env.WHATSMEDI_WPN_CREDENTIAL_FIXTURES_ENABLED==='true' &&
    process.env.NEXT_PUBLIC_SUPABASE_URL==='https://kcwfjvyjpypysxqznqnc.supabase.co' &&
    Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY && process.env.WHATSMEDI_WPN_PRIVATE_ORIGIN);
}
/** Single authenticated, read-only status refresh. Reuses both existing
 * canonical stores. The read is not a publication decision or transaction.
 * No patient data, document metadata or raw stock/profile is returned. */
export async function GET(request:Request){
  if(!configured())return reply(503,{error:'PRIVATE_WORKSPACE_DISABLED'});
  if(request.headers.has('authorization'))return reply(403,{error:'SESSION_REQUIRED'});
  try {
    const ctx=await requireRole('admin');
    const {data,error}=await ctx.supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if(error||data?.currentLevel!=='aal2')throw new ForbiddenError('MFA required');
    const db=supabaseAdmin();
    const actor=await authorizeAccountAccess(db,{userId:ctx.userId,requestedAccountId:ctx.accountId,minimumRole:'admin'});
    const status=await providerActivationStatus(db,actor);
    if(status.provider_type!=='PHARMACY'||status.public_listing_enabled!==false||
       status.regulated_services_enabled!==false||
       !['pending_credentials','pending_review','active'].includes(status.lifecycle_state))
      throw new ForbiddenError('Controlled pharmacy required');
    const credentials=projectPharmacyCredentials(status);
    const receipt=await new SupabasePrivateDisclosureRepository(db).latest(actor);
    const checkedAt=new Date();
    const draft=receipt?{version:receipt.version,stockRows:receipt.stock.length,
      observedAt:receipt.observedAt,stockStatus:draftReadiness(receipt,checkedAt).stock}:null;
    return reply(200,{source:'synthetic_private_backend',checkedAt:checkedAt.toISOString(),
      credentials,draft,publicationAuthorized:false,publication:'not_published',
      qr:'not_issued',billing:'disabled',regulatoryReadiness:'not_assessed'});
  } catch(e) {
    if(e instanceof UnauthorizedError)return reply(401,{error:'SIGN_IN_REQUIRED'});
    if(e instanceof ForbiddenError||(e as {code?:string})?.code==='42501'||
      (e instanceof Error&&e.message==='OWNED_PHARMACY_REQUIRED'))
      return reply(403,{error:'OWNER_AUTHORIZATION_REQUIRED'});
    return reply(503,{error:'PRIVATE_WORKSPACE_UNAVAILABLE'});
  }
}
