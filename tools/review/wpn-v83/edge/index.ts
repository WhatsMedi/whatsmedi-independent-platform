// Type the separate Deno runtime boundary without introducing Deno globals into the Next.js compiler.
export {};
const edgeRuntime = (globalThis as typeof globalThis & {
  Deno: { serve(handler: (request: Request) => Response | Promise<Response>): unknown; env: { get(name: string): string | undefined } };
}).Deno;
// V8.3 private synthetic workspace. Reuses the existing service-only WPN RPC.
// No publication, no new privileges, no new tables, no medicine transactions.
const origin="https://whatsmedi-pharmacy-ui-v2-review-roj0qzp3l-drsmhealth-2137.vercel.app";
const uuid=(v:unknown):v is string=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const demo=(v:unknown,max:number):v is string=>typeof v==="string"&&v.length<=max&&/^DEMO[ A-Z0-9-]+$/.test(v);
const headers={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization,apikey,content-type","Access-Control-Allow-Methods":"POST,OPTIONS","Content-Type":"application/json","Cache-Control":"no-store","Vary":"Origin","X-Content-Type-Options":"nosniff"};
const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers});
const fail=(error:string,status:number)=>reply({ok:false,error},status);
edgeRuntime.serve(async(req:Request)=>{
 if(req.headers.get("origin")&&req.headers.get("origin")!==origin)return fail("origin_denied",403);
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="POST")return fail("method_not_allowed",405);
 const auth=req.headers.get("authorization")||"";
 if(!auth.startsWith("Bearer ")||auth.length>8192)return fail("authentication_required",401);
 const url=edgeRuntime.env.get("SUPABASE_URL"),anon=edgeRuntime.env.get("SUPABASE_ANON_KEY"),service=edgeRuntime.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(!url||!anon||!service)return fail("backend_unavailable",503);
 try{
  const userRes=await fetch(url+"/auth/v1/user",{headers:{apikey:anon,Authorization:auth}});
  if(!userRes.ok)return fail("authentication_required",401);
  const user=await userRes.json();if(!uuid(user.id))return fail("authentication_required",401);
  const adminHeaders={apikey:service,Authorization:"Bearer "+service};
  // Select the actor's own provider only; the RPC rechecks role, ownership,
  // activation state and both publication and regulated-service gates.
  const providerRes=await fetch(url+"/rest/v1/whatsmedi_providers?select=account_id&user_id=eq."+encodeURIComponent(user.id)+"&limit=2",{headers:adminHeaders});
  if(!providerRes.ok)return fail("scope_unavailable",503);
  const owned=await providerRes.json();
  if(!Array.isArray(owned)||owned.length!==1||!uuid(owned[0].account_id))return fail("owned_pharmacy_required",403);
  const stream=req.body?.getReader();if(!stream)return fail("invalid_command",400);
  const chunks:Uint8Array[]=[];let len=0;
  while(true){const {done,value}=await stream.read();if(done)break;len+=value.byteLength;if(len>32768){await stream.cancel();return fail("body_too_large",413)}chunks.push(value)}
  const bytes=new Uint8Array(len);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length}
  let b;try{b=JSON.parse(new TextDecoder().decode(bytes))}catch{return fail("invalid_command",400)}
  if(!b||typeof b!=="object"||Array.isArray(b)||!["read","save"].includes(b.action))return fail("invalid_command",400);
  const args:Record<string,unknown>={p_account:owned[0].account_id,p_actor:user.id,p_action:b.action};
  if(b.action==="read"){
    if(Object.keys(b).some(k=>k!=="action"))return fail("invalid_command",400);
  }else{
    if(Object.keys(b).some(k=>!["action","command","expected","profile","stock","observed"].includes(k)))return fail("invalid_command",400);
    const x=b.profile;
    if(!uuid(b.command)||!Number.isSafeInteger(b.expected)||b.expected<0||b.expected>=2147483647||!x||typeof x!=="object"||Array.isArray(x)||!demo(x.legalName,120)||!demo(x.premisesAddress,240)||typeof x.district!=="string"||!/^[A-Za-z -]{2,80}$/.test(x.district)||typeof x.pinCode!=="string"||!/^[1-9][0-9]{5}$/.test(x.pinCode)||x.category!=="retail"||x.jurisdiction!=="IN-UP"||Object.keys(x).some(k=>!["legalName","premisesAddress","district","pinCode","category","jurisdiction"].includes(k))||!Array.isArray(b.stock)||b.stock.length<1||b.stock.length>100||typeof b.observed!=="string"||!Number.isFinite(Date.parse(b.observed))||Date.parse(b.observed)>Date.now())return fail("invalid_synthetic_draft",400);
    const seen=new Set();for(const r of b.stock){if(!r||typeof r!=="object"||!demo(r.medicine,120)||!["in_stock","out_of_stock"].includes(r.availability)||Object.keys(r).some(k=>!["medicine","availability"].includes(k))||seen.has(r.medicine))return fail("invalid_synthetic_stock",400);seen.add(r.medicine)}
    const profile={legalName:x.legalName,category:"retail",premisesAddress:x.premisesAddress,district:x.district,pinCode:x.pinCode,jurisdiction:"IN-UP"};
    const stock=b.stock.map((r:{medicine:string;availability:string})=>({medicine:r.medicine,availability:r.availability}));
    const observed=new Date(b.observed).toISOString();
    const digest=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify({profile,stock,observed}))))).map(x=>x.toString(16).padStart(2,"0")).join("");
    Object.assign(args,{p_command:b.command,p_expected:b.expected,p_digest:digest,p_profile:profile,p_stock:stock,p_observed:observed});
  }
  const r=await fetch(url+"/rest/v1/rpc/wpn_private_disclosure_v1",{method:"POST",headers:{...adminHeaders,"Content-Type":"application/json"},body:JSON.stringify(args)});
  if(!r.ok){let err;try{err=await r.json()}catch{return fail("backend_unavailable",503)}if(err.code==="42501")return fail("owned_pharmacy_required",403);if(err.code==="23505")return fail("version_or_command_conflict",409);if(err.code==="22023")return fail("invalid_command",400);return fail("backend_unavailable",503)}
  const draft=await r.json();if(draft&&(draft.publicationAuthorized!==false||!demo(draft.disclosure?.legalName,120)||!demo(draft.disclosure?.premisesAddress,240)))return fail("non_synthetic_record_denied",403);
  return reply({ok:true,draft,publicationAuthorized:false});
 }catch{return fail("backend_unavailable",503)}
});
