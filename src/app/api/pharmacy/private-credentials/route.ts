import { requireRole, ForbiddenError, UnauthorizedError } from '@/lib/auth/account';
import { supabaseAdmin } from '@/lib/flows/admin-client';
import { checkRateLimit } from '@/lib/rate-limit';
import { authorizeAccountAccess } from '@/whatsmedi/operations/account-authorization';
import { providerActivationStatus, uploadCredentialDocument } from '@/whatsmedi/operations/provider-activation';
import { wpnPreviewCredentialStorage } from '@/whatsmedi/operations/provider-credential-storage';
import { projectPharmacyCredentials } from '@/whatsmedi/pharmacy-network/credential-readback';
import { boundedBody } from '@/whatsmedi/pharmacy/request-body';
import { validateFile } from '@/whatsmedi/pharmacy/programme';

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
async function context(){
  const ctx=await requireRole('admin');
  const {data,error}=await ctx.supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if(error||data?.currentLevel!=='aal2')throw new ForbiddenError('MFA required');
  const db=supabaseAdmin();
  const actor=await authorizeAccountAccess(db,{userId:ctx.userId,requestedAccountId:ctx.accountId,minimumRole:'admin'});
  const status=await providerActivationStatus(db,actor);
  if(status.provider_type!=='PHARMACY'||status.public_listing_enabled!==false||status.regulated_services_enabled!==false||
    !['pending_credentials','pending_review','active'].includes(status.lifecycle_state))throw new ForbiddenError('Controlled pharmacy required');
  return {db,actor,status};
}
function failure(e:unknown){
  if(e instanceof UnauthorizedError)return reply(401,{error:'SIGN_IN_REQUIRED'});
  if(e instanceof ForbiddenError||(e as {code?:string})?.code==='42501')return reply(403,{error:'OWNER_AUTHORIZATION_REQUIRED'});
  const code=(e as {code?:string})?.code;
  if(code==='23505')return reply(409,{error:'CREDENTIAL_REVIEW_CONFLICT'});
  if(code==='413')return reply(413,{error:'FILE_TOO_LARGE'});
  if(code==='22023'||code==='22P02'||e instanceof SyntaxError||e instanceof TypeError)return reply(400,{error:'INVALID_CREDENTIAL'});
  return reply(503,{error:'CREDENTIAL_STORAGE_UNAVAILABLE'});
}
export async function GET(request:Request){
  if(!configured())return reply(503,{error:'CREDENTIAL_FIXTURES_DISABLED'});
  if(request.headers.has('authorization'))return reply(403,{error:'SESSION_REQUIRED'});
  try{const {status}=await context();return reply(200,{credentials:projectPharmacyCredentials(status),publicationAuthorized:false});}catch(e){return failure(e);}
}
export async function POST(request:Request){
  if(!configured())return reply(503,{error:'CREDENTIAL_FIXTURES_DISABLED'});
  if(request.headers.has('authorization'))return reply(403,{error:'SESSION_REQUIRED'});
  try{
    const origin=new URL(process.env.WHATSMEDI_WPN_PRIVATE_ORIGIN!);
    if(origin.protocol!=='https:'||request.headers.get('origin')!==origin.origin)return reply(403,{error:'ORIGIN_DENIED'});
    const {db,actor}=await context();
    const rate=await checkRateLimit('wpn-credential-fixture:'+actor.accountId+':'+actor.userId,{limit:5,windowMs:60000});
    if(!rate.success)return reply(429,{error:'RATE_LIMITED'});
    if(!request.headers.get('content-type')?.toLowerCase().startsWith('multipart/form-data;'))return reply(415,{error:'MULTIPART_REQUIRED'});
    const body=await boundedBody(request,5_300_000);
    const form=await new Response(body as BodyInit,{headers:{'Content-Type':request.headers.get('content-type')!}}).formData();
    const allowed=['credentialType','file','fictional'];
    if(Array.from(form.keys()).length!==3||Array.from(form.keys()).some(k=>!allowed.includes(k))||form.get('fictional')!=='yes')return reply(400,{error:'FICTIONAL_FIXTURE_REQUIRED'});
    const type=form.get('credentialType'),file=form.get('file');
    if((type!=='drug_licence'&&type!=='pharmacist_registration')||!(file instanceof File)||file.size<4||file.size>5*1024*1024||
      !['application/pdf','image/png','image/jpeg'].includes(file.type))return reply(400,{error:'INVALID_CREDENTIAL'});
    const bytes=new Uint8Array(await file.arrayBuffer());
    validateFile(bytes,file.type);
    const document=await uploadCredentialDocument(db,actor,type,bytes,file.type,wpnPreviewCredentialStorage());
    if(!document||typeof document!=='object'||typeof document.documentId!=='string'||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(document.documentId)||
      document.status!=='pending_review')return reply(503,{error:'UPLOAD_RECEIPT_UNAVAILABLE'});
    return reply(201,{submissionRecorded:true,publicationAuthorized:false});
  }catch(e){return failure(e);}
}
