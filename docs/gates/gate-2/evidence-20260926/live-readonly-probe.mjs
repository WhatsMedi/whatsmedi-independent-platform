import nextEnv from '@next/env';
import {createClient} from '@supabase/supabase-js';
import {randomUUID} from 'node:crypto';
import {writeFile} from 'node:fs/promises';
nextEnv.loadEnvConfig(process.cwd());
const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
if(new URL(url).hostname!=='tyaittqixrzufrqbppqb.supabase.co') throw new Error('Unexpected project');
const service=createClient(url,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
const anonymous=createClient(url,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
const args={p_account:randomUUID(),p_actor:randomUUID(),p_owner:false};
const [guard,denial,settingsResponse]=await Promise.all([
 service.rpc('whatsmedi_require_operator',args),
 anonymous.rpc('whatsmedi_require_operator',args),
 fetch(`${url}/auth/v1/settings`,{headers:{apikey:process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY},signal:AbortSignal.timeout(15000)})
]);
const settings=settingsResponse.ok?await settingsResponse.json():{};
const report={capturedAt:new Date().toISOString(),project:new URL(url).hostname,readOnly:true,newCredentialsCreated:false,
 serviceGuard:{code:guard.error?.code,rpcPresent:guard.error?.code==='42501',missingRpcResolved:guard.error?.code!=='PGRST202'},
 anonymousGuard:{code:denial.error?.code,denied:denial.error?.code==='42501'},
 authPublicSettings:{httpStatus:settingsResponse.status,phoneEnabled:settings.external?.phone??null,smsAutoconfirm:settings.sms_autoconfirm??null},
 externalSmsDelivery:'NOT TESTED',privateSmsProviderConfiguration:'NOT INSPECTED'};
await writeFile('docs/gates/gate-2/evidence-20260926/live-readonly-probe.json',JSON.stringify(report,null,2));
console.log(JSON.stringify(report,null,2));
if(!report.serviceGuard.rpcPresent||!report.anonymousGuard.denied)process.exitCode=1;
