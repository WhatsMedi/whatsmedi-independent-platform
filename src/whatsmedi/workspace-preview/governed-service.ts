import { createHmac, randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

type PrivateConfig={endpoint:string;secret:string;version:'governed-synthetic-runtime.v1';delegation:string}
const configPath=()=>process.env.WHATSMEDI_PRIVATE_GOVERNED_CONFIG??join(tmpdir(),'whatsmedi-private-governed-preview.json')
const valid=(value:unknown):value is PrivateConfig=>{if(!value||typeof value!=='object')return false;const candidate=value as Record<string,unknown>;if(typeof candidate.endpoint!=='string'||typeof candidate.secret!=='string'||candidate.secret.length<16||typeof candidate.delegation!=='string'||candidate.delegation.length<16||candidate.version!=='governed-synthetic-runtime.v1')return false;let url:URL;try{url=new URL(candidate.endpoint)}catch{return false}if(url.pathname!=='/internal/medcaregpt/v1/synthetic-evaluate'||url.search||url.hash)return false;const loopback=url.protocol==='http:'&&(['127.0.0.1','localhost'].includes(url.hostname));const remote=url.protocol==='https:'&&url.hostname!=='localhost'&&url.hostname!=='127.0.0.1';return loopback||remote}
async function loadConfig():Promise<unknown>{
 const endpoint=process.env.WHATSMEDI_PRIVATE_GOVERNED_ENDPOINT
 const secret=process.env.WHATSMEDI_PRIVATE_GOVERNED_SECRET
 const delegation=process.env.WHATSMEDI_PRIVATE_GOVERNED_DELEGATION
 if(endpoint||secret||delegation)return {endpoint,secret,delegation,version:process.env.WHATSMEDI_PRIVATE_GOVERNED_VERSION??'governed-synthetic-runtime.v1'}
 if(process.env.NODE_ENV!=='development')return null
 const raw=await readFile(configPath(),'utf8').catch(()=>null);if(!raw)return null;try{return JSON.parse(raw)}catch{return null}
}
const signature=(secret:string,timestamp:string,nonce:string,body:string)=>createHmac('sha256',secret).update(`${timestamp}.${nonce}.whatsmedi-nextjs-private-preview.${body}`).digest('hex')
type AuthorizedTurn=Readonly<{role:'user'|'assistant';content:string}>
export async function executeGovernedSyntheticFixture(idempotencyKey:string,context:readonly AuthorizedTurn[]){
 if(process.env.WHATSMEDI_PRIVATE_SYNTHETIC_WORKSPACE!=='1'||(process.env.NODE_ENV!=='development'&&process.env.WHATSMEDI_PRIVATE_PREVIEW_ENABLED!=='1'))throw Error('PRIVATE_GOVERNED_SERVICE_DISABLED')
 const config=await loadConfig();if(!valid(config))throw Error('PRIVATE_GOVERNED_SERVICE_UNAVAILABLE')
 const payload={version:config.version,operation:'synthetic_evaluation',fixture:'approved-evaluation-fixture',idempotencyKey,delegation:config.delegation,context:context.slice(-12).map(turn=>({role:turn.role,content:turn.content.slice(0,512)}))},body=JSON.stringify(payload),timestamp=String(Date.now()),nonce=randomUUID(),requestSignature=signature(config.secret,timestamp,nonce,body)
 const response=await fetch(config.endpoint,{method:'POST',headers:{'content-type':'application/json','x-whatsmedi-service':'whatsmedi-nextjs-private-preview','x-whatsmedi-timestamp':timestamp,'x-whatsmedi-nonce':nonce,'x-whatsmedi-signature':requestSignature},body,signal:AbortSignal.timeout(2_000)})
 const result=await response.json().catch(()=>null) as {status?:string;content?:string;correlationId?:string;auditRef?:string;provenanceRef?:string}|null
 if(!response.ok||result?.status!=='completed'||typeof result.content!=='string'||![result.correlationId,result.auditRef,result.provenanceRef].every(value=>typeof value==='string'))throw Error('PRIVATE_GOVERNED_SERVICE_DENIED')
 return Object.freeze({content:result.content,correlationId:result.correlationId!,auditRef:result.auditRef!,provenanceRef:result.provenanceRef!})
}
