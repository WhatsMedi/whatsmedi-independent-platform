/** Review-only HTTP boundary. Not an installed Next.js route.
 * The injected backend MUST enforce authorization and execute the command in
 * a single transaction. The browser never supplies account/actor authority.
 */
export type Scope = {providerId:string; serviceId:string};
export type Actor = {accountId:string; userId:string};
export type QueueAction = 'CHECK_IN'|'CALL'|'CANCEL'|'NO_SHOW'|'START'|'COMPLETE';
export type Command = Scope & {action:QueueAction; resourceId:string; key:string};
export type AtomicBackend = {
  session(request:Request):Promise<Actor|null>;
  read(actor:Actor,scope:Scope):Promise<unknown>;
  execute(actor:Actor,command:Command):Promise<unknown>;
};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const actions = new Set(['CHECK_IN','CALL','CANCEL','NO_SHOW','START','COMPLETE']);
const states = new Set(['WAITING','CALLED','IN_SERVICE','COMPLETED','CANCELLED','NO_SHOW']);
const validId=(x:unknown):x is string=>typeof x==='string'&&uuid.test(x);
const object=(x:unknown):Record<string,unknown>|null=>x!==null&&typeof x==='object'&&!Array.isArray(x)?x as Record<string,unknown>:null;
function scopeOf(x:Record<string,unknown>):Scope|null {
  return validId(x.providerId)&&validId(x.serviceId)?{providerId:x.providerId,serviceId:x.serviceId}:null;
}
export function parseCommand(value:unknown,key:unknown):Command|null {
  const row=object(value);
  if(!row||Object.keys(row).sort().join(',')!=='action,providerId,resourceId,serviceId'||!validId(key))return null;
  const scope=scopeOf(row);
  if(!scope||typeof row.action!=='string'||!actions.has(row.action)||!validId(row.resourceId))return null;
  return {...scope,action:row.action as QueueAction,resourceId:row.resourceId,key};
}
function dateOnly(x:unknown):x is string {
  if(typeof x!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(x))return false;
  const time=Date.parse(x+'T00:00:00Z');
  return Number.isFinite(time)&&new Date(time).toISOString().slice(0,10)===x;
}
function projectEntry(value:unknown,scope:Scope) {
  const row=object(value);
  if(!row||row.providerId!==scope.providerId||row.serviceId!==scope.serviceId||!validId(row.queueEntryId)||typeof row.tokenNumber!=='number'||!Number.isSafeInteger(row.tokenNumber)||row.tokenNumber<1||typeof row.state!=='string'||!states.has(row.state)||!dateOnly(row.queueDay))return null;
  return {queueEntryId:row.queueEntryId,tokenNumber:row.tokenNumber,state:row.state,queueDay:row.queueDay};
}
export function projectQueue(value:unknown,scope:Scope) {
  const row=object(value);
  if(!row||row.providerId!==scope.providerId||row.serviceId!==scope.serviceId||!Array.isArray(row.entries)||row.entries.length>100)return null;
  const entries=row.entries.map(entry=>projectEntry(entry,scope));
  if(entries.some(entry=>!entry))return null;
  const ids=new Set(entries.map(e=>e!.queueEntryId));
  if(ids.size!==entries.length)return null;
  return {entries};
}
class BodyLimit extends Error {}
async function readBounded(request:Request):Promise<unknown> {
  const reader=request.body?.getReader();
  if(!reader)throw new SyntaxError('Missing JSON');
  const decoder=new TextDecoder('utf-8',{fatal:true});
  let bytes=0,source='';
  try {while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>2048){await reader.cancel();throw new BodyLimit();}source+=decoder.decode(value,{stream:true});}source+=decoder.decode();return JSON.parse(source);}
  finally {reader.releaseLock();}
}
const response=(status:number,data:unknown)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
const error=(status:number,code:string)=>response(status,{error:{code}});
/** Explicitly default-off; the production lock cannot be removed by a runtime flag. */
export function createReceptionBoundary(backend:AtomicBackend,config:{environment:string;enabled:boolean;approvedOrigin:string}) {
  return async (request:Request):Promise<Response>=>{
    if(config.environment==='production'||!config.enabled)return error(404,'unavailable');
    if(request.headers.has('authorization'))return error(403,'session_required');
    if(request.method!=='GET'&&request.method!=='POST')return error(405,'method_not_allowed');
    try {
      const url=new URL(request.url);
      if(url.origin!==config.approvedOrigin)return error(403,'origin_denied');
      if(request.method==='POST'&&request.headers.get('origin')!==config.approvedOrigin)return error(403,'origin_denied');
      const actor=await backend.session(request);
      if(!actor||!validId(actor.accountId)||!validId(actor.userId))return error(401,'session_required');
      if(request.method==='GET'){
        if([...url.searchParams.keys()].sort().join(',')!=='providerId,serviceId')return error(400,'invalid_scope');
        const scope=scopeOf(Object.fromEntries(url.searchParams));
        if(!scope)return error(400,'invalid_scope');
        const projected=projectQueue(await backend.read(actor,scope),scope);
        return projected?response(200,{data:projected}):error(502,'invalid_queue_projection');
      }
      if(url.search||request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')return error(400,'invalid_command');
      let input:unknown;
      try{input=await readBounded(request);}catch(e){return e instanceof BodyLimit?error(413,'body_too_large'):error(400,'invalid_json');}
      const command=parseCommand(input,request.headers.get('idempotency-key'));
      if(!command)return error(400,'invalid_command');
      const raw=object(await backend.execute(actor,command));
      const entry=projectEntry(raw,command);
      const expected={CHECK_IN:'WAITING',CALL:'CALLED',CANCEL:'CANCELLED',NO_SHOW:'NO_SHOW',START:'IN_SERVICE',COMPLETE:'COMPLETED'}[command.action];
      if(!entry||!raw||raw.commandKey!==command.key||entry.state!==expected||(command.action!=='CHECK_IN'&&entry.queueEntryId!==command.resourceId))return error(502,'reconciliation_required');
      return response(200,{data:entry});
    } catch(e){
      const code=object(e)?.code;
      if(code==='42501')return error(403,'operation_denied');
      if(code==='23505')return error(409,'command_conflict');
      if(code==='22023')return error(400,'operation_rejected');
      return error(503,'reconciliation_required');
    }
  };
}
