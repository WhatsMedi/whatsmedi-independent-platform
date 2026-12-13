import { ForbiddenError, UnauthorizedError } from '@/lib/auth/account';
import { isAccountAuthorization, type AccountAuthorization } from '../operations/account-authorization';
import type { PrivateDisclosureRepository } from './private-disclosure-repository';

type Dependencies = {
  /** Server-owned flag and origin; never derive these from request headers. */
  enabled: boolean;
  trustedOrigin: string;
  authorizeOwner: () => Promise<AccountAuthorization>;
  repository: Pick<PrivateDisclosureRepository,'save'|'latest'>;
  now?: () => Date;
};
const maxBytes = 1024 * 1024;
const reply = (status:number,body:unknown) => Response.json(body,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
class BoundaryError extends Error {
  constructor(readonly status:number,readonly code:string){super(code);}
}
async function readJson(request:Request):Promise<unknown>{
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json') throw new BoundaryError(415,'JSON_REQUIRED');
  const reader=request.body?.getReader();
  if (!reader) throw new BoundaryError(400,'BODY_REQUIRED');
  const decoder=new TextDecoder('utf-8',{fatal:true});
  let size=0,body='';
  try {
    while(true){
      const {done,value}=await reader.read();
      if(done)break;
      size+=value.byteLength;
      if(size>maxBytes){await reader.cancel();throw new BoundaryError(413,'BODY_TOO_LARGE');}
      body+=decoder.decode(value,{stream:true});
    }
    body+=decoder.decode();
    return JSON.parse(body);
  } catch(error){
    if(error instanceof BoundaryError)throw error;
    throw new BoundaryError(400,'INVALID_JSON');
  } finally {reader.releaseLock();}
}
const fields=['profile','csv','observedAt','commandKey','expectedVersion'] as const;
function command(body:unknown):Parameters<PrivateDisclosureRepository['save']>[1]{
  if(!body||typeof body!=='object'||Array.isArray(body))throw new BoundaryError(400,'INVALID_COMMAND');
  const b=body as Record<string,unknown>;
  if(Object.keys(b).length!==fields.length||Object.keys(b).some(k=>!fields.includes(k as typeof fields[number]))||
    typeof b.csv!=='string'||typeof b.observedAt!=='string'||typeof b.commandKey!=='string'||typeof b.expectedVersion!=='number')
    throw new BoundaryError(400,'INVALID_COMMAND');
  return {profile:b.profile,csv:b.csv,observedAt:b.observedAt,commandKey:b.commandKey,expectedVersion:b.expectedVersion};
}
const invalidDraft=new Set(['INVALID_COMMAND','INVALID_STOCK_FILE','INVALID_STOCK_OBSERVATION','HOSPITAL_PRICE_LEDGER_REVIEW_REQUIRED','INVALID_STOCK_RESULT','STOCK_IMPORT_REJECTED','STOCK_ONLY_COLUMNS_REQUIRED','INVALID_STOCK_ROW','INVALID_MEDICINE_NAME','INVALID_STOCK_STATUS','Invalid pharmacy draft','Unknown field','Invalid category','Outside pilot scope','Invalid pinCode','Invalid legalName','Invalid premisesAddress','Invalid district']);
function failure(error:unknown){
  if(error instanceof BoundaryError)return reply(error.status,{error:error.code});
  if(error instanceof UnauthorizedError)return reply(401,{error:'SIGN_IN_REQUIRED'});
  if(error instanceof ForbiddenError)return reply(403,{error:'OWNER_AUTHORIZATION_REQUIRED'});
  const code=error instanceof Error?error.message:'';
  if(['OWNER_AUTHORIZATION_REQUIRED','OWNED_PHARMACY_REQUIRED'].includes(code))return reply(403,{error:'OWNER_AUTHORIZATION_REQUIRED'});
  if(['COMMAND_CONFLICT','STALE_VERSION'].includes(code))return reply(409,{error:code});
  if(invalidDraft.has(code))return reply(400,{error:'INVALID_DISCLOSURE_OR_STOCK'});
  return reply(503,{error:'PRIVATE_STORAGE_UNAVAILABLE'});
}
/** HTTP contract for the private Pharmacy One workspace. Not mounted as a
 * Next.js route until a reviewed server executor and hosted schema exist.
 * Does not accept account/provider identity, verification or publication flags. */
export function createPrivateDisclosureHandlers(deps:Dependencies){
  async function actor(){
    if(deps.enabled!==true)throw new BoundaryError(503,'PRIVATE_DRAFTS_DISABLED');
    const a=await deps.authorizeOwner();
    if(!isAccountAuthorization(a)||!['owner','admin'].includes(a.role))throw new BoundaryError(403,'OWNER_AUTHORIZATION_REQUIRED');
    return a;
  }
  return {
    GET:async()=>{
      try{return reply(200,{draft:await deps.repository.latest(await actor()),publicationAuthorized:false});}
      catch(error){return failure(error);}
    },
    POST:async(request:Request)=>{
      try{
        if(deps.enabled!==true)throw new BoundaryError(503,'PRIVATE_DRAFTS_DISABLED');
        const configured=new URL(deps.trustedOrigin);
        if(configured.protocol!=='https:'&&!(configured.protocol==='http:'&&['localhost','127.0.0.1'].includes(configured.hostname)))
          throw new BoundaryError(503,'PRIVATE_DRAFTS_DISABLED');
        if(request.headers.get('origin')!==configured.origin)throw new BoundaryError(403,'ORIGIN_DENIED');
        const authorized=await actor();
        const input=command(await readJson(request));
        const draft=await deps.repository.save(authorized,input,deps.now?.()??new Date());
        return reply(draft.replayed?200:201,{draft,publicationAuthorized:false});
      }catch(error){return failure(error);}
    }
  };
}
