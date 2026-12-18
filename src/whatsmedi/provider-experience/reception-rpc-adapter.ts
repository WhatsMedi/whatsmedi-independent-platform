import type {AtomicBackend,Actor,Scope,Command} from './reception-api-candidate';

type RpcClient={rpc(name:string,args:Record<string,unknown>):Promise<{data:unknown;error:unknown}>};
/** Server-only candidate adapter. The SQL RPC must perform authorization and action atomically. */
export function createReceptionRpcBackend(db:RpcClient,session:AtomicBackend['session']):AtomicBackend {
 const invoke=async(name:string,args:Record<string,unknown>)=>{
  const {data,error}=await db.rpc(name,args);if(error)throw error;return data;
 };
 const base=(actor:Actor,scope:Scope)=>({p_account:actor.accountId,p_actor:actor.userId,p_provider:scope.providerId,p_service:scope.serviceId});
 return {session,read:(actor,scope)=>invoke('whatsmedi_reception_queue_read',base(actor,scope)),
 execute:(actor:Actor,command:Command)=>{
  const scope=base(actor,command);
  if(command.action==='CHECK_IN')return invoke('whatsmedi_reception_queue_checkin',{...scope,p_request:command.resourceId,p_key:command.key});
  const state={CALL:'CALLED',CANCEL:'CANCELLED',NO_SHOW:'NO_SHOW',START:'IN_SERVICE',COMPLETE:'COMPLETED'}[command.action];
  if(!state)throw {code:'22023'};
  return invoke('whatsmedi_reception_queue_transition',{...scope,p_queue:command.resourceId,p_state:state,p_key:command.key});
 }};
}
