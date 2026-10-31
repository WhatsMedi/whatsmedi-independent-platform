import { createHmac, randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

type PrivateConfig={endpoint:string;secret:string;version:'governed-synthetic-runtime.v1'}
const configPath=()=>process.env.WHATSMEDI_PRIVATE_GOVERNED_CONFIG??join(tmpdir(),'whatsmedi-private-governed-preview.json')
const valid=(value:unknown):value is PrivateConfig=>{if(!value||typeof value!=='object')return false;const candidate=value as Record<string,unknown>;return typeof candidate.endpoint==='string'&&/^http:\/\/127\.0\.0\.1:\d+\/internal\/medcaregpt\/v1\/synthetic-evaluate$/.test(candidate.endpoint)&&typeof candidate.secret==='string'&&candidate.secret.length>=16&&candidate.version==='governed-synthetic-runtime.v1'}
const signature=(secret:string,timestamp:string,nonce:string,body:string)=>createHmac('sha256',secret).update(`${timestamp}.${nonce}.whatsmedi-nextjs-private-preview.${body}`).digest('hex')
type AuthorizedTurn=Readonly<{role:'user'|'assistant';content:string}>
export async function executeGovernedSyntheticFixture(idempotencyKey:string,context:readonly AuthorizedTurn[]){
 if(process.env.NODE_ENV!=='development'||process.env.WHATSMEDI_PRIVATE_SYNTHETIC_WORKSPACE!=='1')throw Error('PRIVATE_GOVERNED_SERVICE_DISABLED')
 const raw=await readFile(configPath(),'utf8').catch(()=>null);let config:unknown=null;try{config=raw?JSON.parse(raw):null}catch{}if(!valid(config))throw Error('PRIVATE_GOVERNED_SERVICE_UNAVAILABLE')
 const payload={version:config.version,operation:'synthetic_evaluation',fixture:'approved-evaluation-fixture',idempotencyKey,context:context.slice(-12).map(turn=>({role:turn.role,content:turn.content.slice(0,512)}))},body=JSON.stringify(payload),timestamp=String(Date.now()),nonce=randomUUID(),requestSignature=signature(config.secret,timestamp,nonce,body)
 const response=await fetch(config.endpoint,{method:'POST',headers:{'content-type':'application/json','x-whatsmedi-service':'whatsmedi-nextjs-private-preview','x-whatsmedi-timestamp':timestamp,'x-whatsmedi-nonce':nonce,'x-whatsmedi-signature':requestSignature},body,signal:AbortSignal.timeout(2_000)})
 const result=await response.json().catch(()=>null) as {status?:string;content?:string;correlationId?:string;auditRef?:string;provenanceRef?:string}|null
 if(!response.ok||result?.status!=='completed'||typeof result.content!=='string'||![result.correlationId,result.auditRef,result.provenanceRef].every(value=>typeof value==='string'))throw Error('PRIVATE_GOVERNED_SERVICE_DENIED')
 return Object.freeze({content:result.content,correlationId:result.correlationId!,auditRef:result.auditRef!,provenanceRef:result.provenanceRef!})
}
