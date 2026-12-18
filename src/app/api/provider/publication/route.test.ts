import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h=vi.hoisted(()=>({requireOperator:vi.fn(),checkRateLimit:vi.fn(),rpc:vi.fn(),from:vi.fn()}));
vi.mock('@/whatsmedi/operations/auth',async(importOriginal)=>({
  ...(await importOriginal<typeof import('@/whatsmedi/operations/auth')>()),requireOperator:h.requireOperator,
}));
vi.mock('@/lib/rate-limit',()=>({checkRateLimit:h.checkRateLimit}));
import { GET, POST } from './route';
import { UnauthorizedError } from '@/lib/auth/account';

const accountId='10000000-0000-4000-8000-000000000001';
const userId='20000000-0000-4000-8000-000000000001';
const providerId='30000000-0000-4000-8000-000000000001';
const origin='https://preview.example.invalid';
const endpoint=origin+'/api/provider/publication';
const body={providerId,action:'save',expectedRevision:0,displayName:'Demo Clinic'};
const actor={db:{rpc:h.rpc,from:h.from},authorization:{accountId,userId,role:'owner'}};

function post(input:unknown=body, extra:Record<string,string>={}) {
  return new Request(endpoint,{method:'POST',headers:{origin,'content-type':'application/json',...extra},body:JSON.stringify(input)});
}
beforeEach(()=>{
  vi.resetAllMocks();
  vi.stubEnv('NODE_ENV','test');
  vi.stubEnv('WHATSMEDI_ENABLE_PUBLICATION_CANDIDATE','true');
  h.requireOperator.mockResolvedValue(actor);
  h.checkRateLimit.mockResolvedValue({success:true});
  h.rpc.mockResolvedValue({data:{revision:1,state:'draft',publicListingEnabled:false},error:null});
});
afterEach(()=>vi.unstubAllEnvs());

describe('private publication candidate HTTP boundary',()=>{
  it('is default-off and cannot be enabled in production',async()=>{
    vi.stubEnv('WHATSMEDI_ENABLE_PUBLICATION_CANDIDATE','');
    expect((await POST(post())).status).toBe(404);
    vi.stubEnv('WHATSMEDI_ENABLE_PUBLICATION_CANDIDATE','true');
    vi.stubEnv('NODE_ENV','production');
    expect((await POST(post())).status).toBe(404);
    expect(h.requireOperator).not.toHaveBeenCalled();
  });
  it('denies API keys, cross-origin requests and unauthenticated sessions',async()=>{
    expect((await POST(post(body,{authorization:'Bearer synthetic'}))).status).toBe(403);
    expect((await POST(post(body,{origin:'https://other.invalid'}))).status).toBe(403);
    h.requireOperator.mockRejectedValueOnce(new UnauthorizedError());
    expect((await POST(post())).status).toBe(401);
    expect(h.rpc).not.toHaveBeenCalled();
  });
  it.each([{accountId:'other'},{actorId:'other'},{providerType:'DOCTOR'},{action:'publish'},{expectedRevision:-1},{displayName:'<script>'}])('rejects unapproved input %s',async extra=>{
    expect((await POST(post({...body,...extra}))).status).toBe(400);
    expect(h.rpc).not.toHaveBeenCalled();
  });
  it('rejects oversized streamed bodies and non-review roles',async()=>{
    expect((await POST(post({...body,displayName:'a'.repeat(5000)}))).status).toBe(413);
    h.requireOperator.mockResolvedValueOnce({...actor,authorization:{...actor.authorization,role:'agent'}});
    expect((await POST(post())).status).toBe(403);
    expect(h.rpc).not.toHaveBeenCalled();
  });
  it('derives authority from session and strips extra response fields',async()=>{
    h.rpc.mockResolvedValueOnce({data:{revision:1,state:'draft',publicListingEnabled:false,privateId:'do-not-return'},error:null});
    const result=await POST(post());
    expect(result.status).toBe(200);
    expect(result.headers.get('Cache-Control')).toContain('no-store');
    expect(await result.json()).toEqual({data:{revision:1,state:'draft',publicListingEnabled:false}});
    expect(h.rpc).toHaveBeenCalledWith('whatsmedi_prepare_provider_publication',{
      p_account:accountId,p_actor:userId,p_provider:providerId,p_action:'save',p_expected_revision:0,p_display_name:'Demo Clinic',
    });
  });
  it('fails closed on SQL denial, stale revision and unexpected publication result',async()=>{
    h.rpc.mockResolvedValueOnce({error:{code:'42501',message:'Denied'}});
    expect((await POST(post())).status).toBe(403);
    h.rpc.mockResolvedValueOnce({error:{code:'23505',message:'Stale'}});
    expect((await POST(post())).status).toBe(409);
    h.rpc.mockResolvedValueOnce({data:{revision:1,state:'draft',publicListingEnabled:true},error:null});
    expect((await POST(post())).status).toBe(500);
  });
  it('reads only the account-local draft projection and never exposes private identifiers',async()=>{
    const makeQuery=(data:unknown)=>{
      const query={select:vi.fn(),eq:vi.fn(),maybeSingle:vi.fn().mockResolvedValue({data,error:null})};
      query.select.mockReturnValue(query);query.eq.mockReturnValue(query);return query;
    };
    const providerQuery=makeQuery({id:providerId,user_id:userId});
    const draftQuery=makeQuery({revision:2,state:'consented',display_name:'Demo Clinic',provider_type:'CLINIC',public_id:'private'});
    h.from.mockReturnValueOnce(providerQuery).mockReturnValueOnce(draftQuery);
    const result=await GET(new Request(endpoint+'?providerId='+providerId));
    expect(result.status).toBe(200);
    expect(providerQuery.eq).toHaveBeenCalledWith('account_id',accountId);
    expect(draftQuery.eq).toHaveBeenCalledWith('account_id',accountId);
    expect(await result.json()).toEqual({data:{revision:2,state:'consented',mode:'owner',publicListingEnabled:false,fields:{displayName:'Demo Clinic',providerType:'CLINIC'}}});
    h.from.mockReturnValueOnce(makeQuery(null));
    expect((await GET(new Request(endpoint+'?providerId='+providerId))).status).toBe(403);
  });
});
