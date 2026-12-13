import { requireRole, ForbiddenError } from '@/lib/auth/account';
import { supabaseAdmin } from '@/lib/flows/admin-client';
import { authorizeAccountAccess } from '@/whatsmedi/operations/account-authorization';
import { createPrivateDisclosureHandlers } from '@/whatsmedi/pharmacy-network/private-disclosure-http';
import { SupabasePrivateDisclosureRepository } from '@/whatsmedi/pharmacy-network/supabase-private-disclosure-repository';

export const runtime='nodejs';
export const dynamic='force-dynamic';

/** Explicitly restricted to the existing synthetic preview project.
 * Real pharmacy data and production deployment are not approved here. */
function configured(){
  return process.env.VERCEL_ENV==='preview' &&
    process.env.WHATSMEDI_WPN_PRIVATE_DRAFTS_ENABLED==='true' &&
    process.env.NEXT_PUBLIC_SUPABASE_URL==='https://kcwfjvyjpypysxqznqnc.supabase.co' &&
    Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY && process.env.WHATSMEDI_WPN_PRIVATE_ORIGIN);
}
function unavailable(){
  return Response.json({error:'PRIVATE_DRAFTS_DISABLED'},{status:503,headers:{'Cache-Control':'private, no-store'}});
}
function handlers(){
  const db=supabaseAdmin();
  return createPrivateDisclosureHandlers({
    enabled:true,
    trustedOrigin:process.env.WHATSMEDI_WPN_PRIVATE_ORIGIN!,
    authorizeOwner:async()=>{
      const ctx=await requireRole('admin');
      const {data,error}=await ctx.supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if(error||data?.currentLevel!=='aal2')throw new ForbiddenError('Multi-factor authentication required');
      return authorizeAccountAccess(db,{userId:ctx.userId,requestedAccountId:ctx.accountId,minimumRole:'admin'});
    },
    repository:new SupabasePrivateDisclosureRepository(db),
  });
}
function sessionRequired(){
  return Response.json({error:'SESSION_REQUIRED'},{status:403,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
}
export async function GET(request:Request){
  if(!configured())return unavailable();
  if(request.headers.has('authorization'))return sessionRequired();
  try{return await handlers().GET();}catch{return unavailable();}
}
export async function POST(request:Request){
  if(!configured())return unavailable();
  if(request.headers.has('authorization'))return sessionRequired();
  try{return await handlers().POST(request);}catch{return unavailable();}
}
