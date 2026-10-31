import { loadEnv } from 'vite';
import { createClient } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';
import { readFile,writeFile } from 'node:fs/promises';
const root='docs/gates/gate-3/hosted-certification-20260927/';
const env=loadEnv('test',process.cwd(),'');
const manifest=JSON.parse(await readFile(root+'manifest.json','utf8'));
if(new URL(env.NEXT_PUBLIC_SUPABASE_URL).hostname!==manifest.project+'.supabase.co')throw Error('Target mismatch');
const db=createClient(env.NEXT_PUBLIC_SUPABASE_URL,env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
const results=[];
for(const actor of manifest.actors){
 const {data,error}=await db.auth.admin.getUserById(actor.userId);
 if(error||data.user.user_metadata.gate3_run_id!==manifest.runId)throw Error('Run ownership mismatch');
 const retired=await db.auth.admin.updateUserById(actor.userId,{password:randomUUID()+randomUUID(),ban_duration:'876000h',user_metadata:{...data.user.user_metadata,gate3_retired:true}});
 if(retired.error)throw Error('Credential retirement failed');
 const role=await db.from('profiles').update({account_role:'viewer'}).eq('user_id',actor.userId).eq('account_id',actor.accountId);
 const verify=await db.auth.admin.getUserById(actor.userId);
 if(verify.error||Date.parse(verify.data.user.banned_until)<Date.now())throw Error('Ban read-back failed');
 actor.retired=true;
 results.push({actor:actor.label,credentialReplaced:true,banVerified:true,viewerRole:!role.error});
 await writeFile(root+'manifest.json',JSON.stringify(manifest,null,2));
}
await writeFile(root+'credential-retirement.json',JSON.stringify({results,checkedAt:new Date().toISOString()},null,2));
console.log('Both synthetic credentials replaced and bans independently verified.');
