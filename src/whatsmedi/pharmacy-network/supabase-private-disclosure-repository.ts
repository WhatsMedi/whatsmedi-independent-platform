import type { SupabaseClient } from '@supabase/supabase-js';
import { isAccountAuthorization, type AccountAuthorization } from '../operations/account-authorization';
import { prepareDisclosureCommand, type DisclosureCommand, type PrivateDisclosureRepository } from './private-disclosure-repository';

import { parseSavedDisclosureReceipt } from './saved-disclosure-view';

type Receipt = NonNullable<Awaited<ReturnType<PrivateDisclosureRepository['latest']>>>;
function parseReceipt(data:unknown):Receipt & {replayed:boolean}{
  if(!data||typeof data!=='object'||Array.isArray(data))throw Error('PERSISTENCE_FAILED');
  const r=data as Record<string,unknown>;
  if(typeof r.replayed!=='boolean')throw Error('PERSISTENCE_FAILED');
  try {
    // Enforce the same stock-only and profile allowlist on the server before
    // returning any data to the client. Do not leak a drifted RPC response.
    return {...parseSavedDisclosureReceipt(r),replayed:r.replayed};
  } catch {
    throw Error('PERSISTENCE_FAILED');
  }
}
export class SupabasePrivateDisclosureRepository implements Pick<PrivateDisclosureRepository,'save'|'latest'>{
  constructor(private readonly db:SupabaseClient){}
  private async call(actor:AccountAuthorization,action:'read'|'save',args:Record<string,unknown>={}){
    if(!isAccountAuthorization(actor)||!['owner','admin'].includes(actor.role))throw Error('OWNER_AUTHORIZATION_REQUIRED');
    const {data,error}=await this.db.rpc('wpn_private_disclosure_v1',{...args,p_account:actor.accountId,p_actor:actor.userId,p_action:action});
    if(error){
      if(error.code==='42501')throw Error('OWNED_PHARMACY_REQUIRED');
      if(error.code==='23505')throw Error(error.message==='STALE_VERSION'?'STALE_VERSION':'COMMAND_CONFLICT');
      if(error.code==='22023')throw Error('INVALID_COMMAND');
      throw Error('PERSISTENCE_FAILED');
    }
    return data;
  }
  async latest(actor:AccountAuthorization){
    const data=await this.call(actor,'read');
    if(data===null)return null;
    const {replayed: _replay,...receipt}=parseReceipt(data);
    void _replay;
    return receipt;
  }
  async save(actor:AccountAuthorization,input:DisclosureCommand,now=new Date()){
    if(!isAccountAuthorization(actor))throw Error('OWNER_AUTHORIZATION_REQUIRED');
    const {profile,snapshot,digest}=prepareDisclosureCommand(input,now);
    const data=await this.call(actor,'save',{p_command:input.commandKey,p_expected:input.expectedVersion,p_digest:digest,p_profile:profile,p_stock:snapshot.rows,p_observed:snapshot.observedAt});
    const receipt=parseReceipt(data);
    if(receipt.version!==input.expectedVersion+1||receipt.observedAt!==snapshot.observedAt||
      JSON.stringify(receipt.disclosure)!==JSON.stringify(profile)||
      JSON.stringify(receipt.stock)!==JSON.stringify(snapshot.rows))throw Error('PERSISTENCE_FAILED');
    return receipt;
  }
}
