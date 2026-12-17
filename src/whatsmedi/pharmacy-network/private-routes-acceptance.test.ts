import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ForbiddenError, UnauthorizedError } from '@/lib/auth/account';

const mock=vi.hoisted(()=>({
  role:vi.fn(),admin:vi.fn(),profile:vi.fn(),rpc:vi.fn(),activation:vi.fn(),
  upload:vi.fn(),storage:vi.fn(),rate:vi.fn(),
}));
vi.mock('@/lib/auth/account',async original=>({
  ...(await original<typeof import('@/lib/auth/account')>()),requireRole:mock.role,
}));
vi.mock('@/lib/flows/admin-client',()=>({supabaseAdmin:mock.admin}));
vi.mock('@/whatsmedi/operations/provider-activation',()=>({
  providerActivationStatus:mock.activation,uploadCredentialDocument:mock.upload,
}));
vi.mock('@/whatsmedi/operations/provider-credential-storage',()=>({wpnPreviewCredentialStorage:mock.storage}));
vi.mock('@/lib/rate-limit',()=>({checkRateLimit:mock.rate}));

import * as disclosure from '@/app/api/pharmacy/private-disclosures/route';
import * as credentials from '@/app/api/pharmacy/private-credentials/route';
import * as workspace from '@/app/api/pharmacy/private-workspace/route';

const origin='https://wpn.example.invalid';
const account='10000000-0000-4000-8000-000000000001';
const other='10000000-0000-4000-8000-000000000002';
const user='20000000-0000-4000-8000-000000000001';
const get=(headers:Record<string,string>={})=>new Request(origin+'/api/pharmacy/private-disclosures',{headers});
const post=(headers:Record<string,string>={},body='{}')=>new Request(origin+'/api/pharmacy/private-disclosures',{method:'POST',headers:{origin,'content-type':'application/json',...headers},body});
function context(level='aal2',accountId=account){
  return {accountId,userId:user,supabase:{auth:{mfa:{getAuthenticatorAssuranceLevel:async()=>({data:{currentLevel:level},error:null})}}}};
}
beforeEach(()=>{
  vi.resetAllMocks();
  vi.stubEnv('VERCEL_ENV','preview');
  vi.stubEnv('WHATSMEDI_WPN_PRIVATE_DRAFTS_ENABLED','true');
  vi.stubEnv('WHATSMEDI_WPN_CREDENTIAL_FIXTURES_ENABLED','true');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL','https://kcwfjvyjpypysxqznqnc.supabase.co');
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY','fictional-test-value');
  vi.stubEnv('WHATSMEDI_WPN_PRIVATE_ORIGIN',origin);
  mock.role.mockResolvedValue(context());
  mock.profile.mockResolvedValue({data:{account_id:account,account_role:'owner'},error:null});
  mock.rpc.mockResolvedValue({data:null,error:null});
  mock.admin.mockReturnValue({from:()=>({select:()=>({eq:()=>({maybeSingle:mock.profile})})}),rpc:mock.rpc});
  mock.activation.mockResolvedValue({provider_type:'PHARMACY',public_listing_enabled:false,regulated_services_enabled:false,lifecycle_state:'pending_review',verification_status:'pending_review',credentials:[]});
  mock.rate.mockResolvedValue({success:true});
});
afterEach(()=>vi.unstubAllEnvs());

describe('mounted WPN private route acceptance — mocked transport only',()=>{
  it('fails closed for production, wrong project, or disabled fixture flag',async()=>{
    vi.stubEnv('VERCEL_ENV','production');
    expect((await disclosure.GET(get())).status).toBe(503);
    expect((await credentials.GET(get())).status).toBe(503);
    vi.stubEnv('VERCEL_ENV','preview');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL','https://wrong.example.invalid');
    expect((await disclosure.POST(post())).status).toBe(503);
    expect((await credentials.POST(post())).status).toBe(503);
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL','https://kcwfjvyjpypysxqznqnc.supabase.co');
    vi.stubEnv('WHATSMEDI_WPN_CREDENTIAL_FIXTURES_ENABLED','false');
    expect((await credentials.GET(get())).status).toBe(503);
    expect(mock.admin).not.toHaveBeenCalled();
  });
  it.each(['http://wpn.example.invalid', 'not-a-url', 'https://wpn.example.invalid/private', 'https://user:pass@wpn.example.invalid', 'https://wpn.example.invalid?token=fixture'])('rejects an invalid preview origin before any private read: %s',async invalidOrigin=>{
    vi.stubEnv('WHATSMEDI_WPN_PRIVATE_ORIGIN',invalidOrigin);
    for(const route of [disclosure,credentials,workspace]){
      expect((await route.GET(get())).status).toBe(503);
    }
    expect(mock.role).not.toHaveBeenCalled();
    expect(mock.admin).not.toHaveBeenCalled();
  });
  it('keeps disclosure-only preview distinct from credential fixture permission',async()=>{
    vi.stubEnv('WHATSMEDI_WPN_CREDENTIAL_FIXTURES_ENABLED','false');
    expect((await disclosure.GET(get())).status).toBe(200);
    expect((await credentials.GET(get())).status).toBe(503);
    expect((await workspace.GET(get())).status).toBe(503);
  });
  it('rejects caller authorization headers and cross-origin writes before database reads',async()=>{
    const headers={authorization:'Bearer fictional'};
    for(const route of [disclosure,credentials]){
      expect((await route.GET(get(headers))).status).toBe(403);
      expect((await route.POST(post(headers))).status).toBe(403);
      expect((await route.POST(post({origin:'https://foreign.example.invalid'}))).status).toBe(403);
    }
    expect(mock.role).not.toHaveBeenCalled();
    expect(mock.rpc).not.toHaveBeenCalled();
    expect(mock.upload).not.toHaveBeenCalled();
  });
  it('denies missing session, inadequate role, MFA or cross-account context',async()=>{
    for(const route of [disclosure,credentials]){
      mock.role.mockRejectedValueOnce(new UnauthorizedError());
      expect((await route.GET(get())).status).toBe(401);
      mock.role.mockRejectedValueOnce(new ForbiddenError());
      expect((await route.GET(get())).status).toBe(403);
      mock.role.mockResolvedValueOnce(context('aal1'));
      expect((await route.GET(get())).status).toBe(403);
      mock.role.mockResolvedValueOnce(context('aal2',other));
      expect((await route.GET(get())).status).toBe(403);
    }
    expect(mock.rpc).not.toHaveBeenCalled();
    expect(mock.activation).not.toHaveBeenCalled();
  });
  it('reads the exact verified account and actor and returns a private empty draft',async()=>{
    const response=await disclosure.GET(get());
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    expect(await response.json()).toEqual({draft:null,publicationAuthorized:false});
    expect(mock.rpc).toHaveBeenCalledWith('wpn_private_disclosure_v1',{p_account:account,p_actor:user,p_action:'read'});
  });
  it('rejects client account and publication claims, and exposes no credential document details',async()=>{
    expect((await disclosure.POST(post({},JSON.stringify({accountId:other,publicationAuthorized:true})))).status).toBe(400);
    expect(mock.rpc).not.toHaveBeenCalled();
    mock.activation.mockResolvedValueOnce({provider_type:'PHARMACY',public_listing_enabled:false,regulated_services_enabled:false,lifecycle_state:'pending_review',verification_status:'pending_review',credentials:[{credential_type:'drug_licence',status:'pending_review',storage_key:'must-not-leak',reviewer_reason:'private'}]});
    const res=await credentials.GET(get());
    expect(res.status).toBe(200);
    const body=await res.json();
    expect(body).toMatchObject({credentials:{credentials:[{type:'drug_licence',status:'pending_review'},{type:'pharmacist_registration',status:'not_submitted'}],publicationAuthorized:false},publicationAuthorized:false});
    expect(JSON.stringify(body)).not.toContain('must-not-leak');
    expect(JSON.stringify(body)).not.toContain('reviewer_reason');
    mock.activation.mockResolvedValueOnce({provider_type:'PHARMACY',public_listing_enabled:true,regulated_services_enabled:false,lifecycle_state:'active'});
    expect((await credentials.GET(get())).status).toBe(403);
  });
  it('does not accept a non-multipart credential write or touch storage',async()=>{
    expect((await credentials.POST(post())).status).toBe(415);
    expect(mock.upload).not.toHaveBeenCalled();
    expect(mock.storage).not.toHaveBeenCalled();
  });
  it('fails closed if RPC readback includes unexpected disclosure data or invalid stock',async()=>{
    const receipt={id:'30000000-0000-4000-8000-000000000001',version:1,disclosure:{legalName:'Fictional pharmacy',category:'retail',premisesAddress:'Synthetic address',district:'Gautam Buddha Nagar',pinCode:'201301',jurisdiction:'IN-UP'},stock:[{medicine:'Fictional A',availability:'in_stock'}],observedAt:'2026-01-01T10:00:00.000Z',publicationAuthorized:false,replayed:false};
    mock.rpc.mockResolvedValueOnce({data:receipt,error:null});
    const valid=await disclosure.GET(get());
    expect(valid.status).toBe(200);
    expect(await valid.json()).toMatchObject({draft:{id:receipt.id,stock:receipt.stock},publicationAuthorized:false});
    for(const data of [
      {...receipt,stock:[{...receipt.stock[0],patient:'private-fixture'}]},
      {...receipt,disclosure:{...receipt.disclosure,licenceDocument:'private-fixture'}},
      {...receipt,publicationAuthorized:true},
      {...receipt,observedAt:'invalid-date'},
    ]){
      mock.rpc.mockResolvedValueOnce({data,error:null});
      const res=await disclosure.GET(get());
      expect(res.status).toBe(503);
      expect(await res.json()).toEqual({error:'PRIVATE_STORAGE_UNAVAILABLE'});
    }
  });
  it('rejects a valid-looking but mismatched save receipt',async()=>{
    const profile={legalName:'Fictional pharmacy',category:'retail',premisesAddress:'Synthetic address',district:'Gautam Buddha Nagar',pinCode:'201301',jurisdiction:'IN-UP'};
    const observedAt='2026-01-01T10:00:00.000Z';
    const command={profile,csv:'Brand,Quantity\nFictional A,5',observedAt,expectedVersion:0,commandKey:'30000000-0000-4000-8000-000000000002'};
    const receipt={id:'30000000-0000-4000-8000-000000000001',version:1,disclosure:profile,stock:[{medicine:'Fictional A',availability:'in_stock'}],observedAt,publicationAuthorized:false,replayed:false};
    mock.rpc.mockResolvedValueOnce({data:receipt,error:null});
    expect((await disclosure.POST(post({},JSON.stringify(command)))).status).toBe(201);
    mock.rpc.mockResolvedValueOnce({data:{...receipt,version:2},error:null});
    const result=await disclosure.POST(post({},JSON.stringify(command)));
    expect(result.status).toBe(503);
    expect(await result.json()).toEqual({error:'PRIVATE_STORAGE_UNAVAILABLE'});
  });

  it('reads both canonical private stores with the same authenticated account and actor',async()=>{
    const observedAt='2026-01-01T10:00:00.000Z';
    mock.rpc.mockResolvedValueOnce({data:{id:'30000000-0000-4000-8000-000000000001',version:2,disclosure:{legalName:'Fictional private name',category:'retail',premisesAddress:'Synthetic address',district:'Gautam Buddha Nagar',pinCode:'201301',jurisdiction:'IN-UP'},stock:[{medicine:'Fictional private item',availability:'in_stock'}],observedAt,publicationAuthorized:false,replayed:false},error:null});
    mock.activation.mockResolvedValueOnce({provider_type:'PHARMACY',public_listing_enabled:false,regulated_services_enabled:false,lifecycle_state:'pending_review',verification_status:'pending_review',credentials:[{credential_type:'drug_licence',status:'pending_review'}],documents:[{storage_key:'private-fixture'}]});
    const res=await workspace.GET(get());
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('private, no-store');
    const body=await res.json();
    expect(body).toMatchObject({source:'synthetic_private_backend',draft:{version:2,stockRows:1,observedAt,stockStatus:'review_required'},credentials:{credentials:[{type:'drug_licence',status:'pending_review'},{type:'pharmacist_registration',status:'not_submitted'}]},publicationAuthorized:false,publication:'not_published',qr:'not_issued',billing:'disabled'});
    expect(JSON.stringify(body)).not.toMatch(/Fictional private|private-fixture/);
    expect(mock.role).toHaveBeenCalledTimes(1);
    expect(mock.rpc).toHaveBeenCalledWith('wpn_private_disclosure_v1',{p_account:account,p_actor:user,p_action:'read'});
  });
  it('returns an explicitly empty draft, never a fictional saved record',async()=>{
    const res=await workspace.GET(get());
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({draft:null,publicationAuthorized:false,regulatoryReadiness:'not_assessed'});
  });
  it('does not disclose a partial workspace on failure of either store',async()=>{
    mock.activation.mockRejectedValueOnce(Error('unavailable'));
    expect((await workspace.GET(get())).status).toBe(503);
    expect(mock.rpc).not.toHaveBeenCalled();
    mock.rpc.mockResolvedValueOnce({data:null,error:{code:'42501'}});
    const denied=await workspace.GET(get());
    expect(denied.status).toBe(403);
    expect(await denied.json()).toEqual({error:'OWNER_AUTHORIZATION_REQUIRED'});
  });
  it('denies unauthorized or non-preview workspace access without touching private stores',async()=>{
    expect((await workspace.GET(get({authorization:'Bearer fictional'}))).status).toBe(403);
    mock.role.mockResolvedValueOnce(context('aal1'));
    expect((await workspace.GET(get())).status).toBe(403);
    mock.role.mockResolvedValueOnce(context('aal2',other));
    expect((await workspace.GET(get())).status).toBe(403);
    vi.stubEnv('VERCEL_ENV','production');
    expect((await workspace.GET(get())).status).toBe(503);
    expect(mock.activation).not.toHaveBeenCalled();
    expect(mock.rpc).not.toHaveBeenCalled();
  });

  it('accepts only valid fictional multipart bytes and a confirmed canonical upload receipt',async()=>{
    const storage={upload:vi.fn(),download:vi.fn(),remove:vi.fn()};
    mock.storage.mockReturnValue(storage);
    const request=(bytes:string,fictional='yes',extra=false)=>{
      const form=new FormData();
      form.set('credentialType','drug_licence');
      form.set('fictional',fictional);
      form.set('file',new Blob([bytes],{type:'application/pdf'}),'fixture.pdf');
      if(extra)form.set('accountId',other);
      return new Request(origin+'/api/pharmacy/private-credentials',{method:'POST',headers:{origin},body:form});
    };
    expect((await credentials.POST(request('not a PDF'))).status).toBe(400);
    expect((await credentials.POST(request('%PDF-1.7','no'))).status).toBe(400);
    expect((await credentials.POST(request('%PDF-1.7','yes',true))).status).toBe(400);
    expect(mock.upload).not.toHaveBeenCalled();
    mock.upload.mockResolvedValueOnce({});
    expect((await credentials.POST(request('%PDF-1.7'))).status).toBe(503);
    mock.upload.mockResolvedValueOnce({documentId:'30000000-0000-4000-8000-000000000001',status:'pending_review',storageKey:'private-fixture'});
    const result=await credentials.POST(request('%PDF-1.7'));
    expect(result.status).toBe(201);
    expect(await result.json()).toEqual({submissionRecorded:true,publicationAuthorized:false});
    mock.upload.mockRejectedValueOnce(Object.assign(Error('duplicate'),{code:'23505'}));
    expect((await credentials.POST(request('%PDF-1.7'))).status).toBe(409);
    mock.rate.mockResolvedValueOnce({success:false});
    expect((await credentials.POST(request('%PDF-1.7'))).status).toBe(429);
    expect(mock.upload).toHaveBeenCalledTimes(3);
  });

});
