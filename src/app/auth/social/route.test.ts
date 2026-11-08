import {beforeEach,describe,expect,it,vi} from 'vitest'
import {GET} from './route'
const mocks=vi.hoisted(()=>({exchange:vi.fn(),user:vi.fn(),profile:vi.fn()}))
vi.mock('@/lib/supabase/server',()=>({createClient:async()=>({auth:{exchangeCodeForSession:mocks.exchange,getUser:mocks.user},from:()=>({select:()=>({eq:()=>({maybeSingle:mocks.profile})})})})}))
beforeEach(()=>{vi.clearAllMocks();process.env.NEXT_PUBLIC_SITE_URL='https://site.example';mocks.exchange.mockResolvedValue({error:null});mocks.user.mockResolvedValue({data:{user:{id:'user'}},error:null});mocks.profile.mockResolvedValue({data:{full_name:'Existing Name'},error:null})})
describe('passwordless social callback',()=>{
  it('exchanges PKCE code and returns to the intended workspace without a recovery marker',async()=>{
    const r=await GET(new Request('https://site.example/auth/social?code=code&next=%2Fprovider'))
    expect(r.headers.get('location')).toBe('https://site.example/provider');expect(r.headers.get('set-cookie')).toBeNull();expect(mocks.exchange).toHaveBeenCalledWith('code')
  })
  it('asks only for a genuinely missing name and preserves the return destination',async()=>{
    mocks.profile.mockResolvedValue({data:{full_name:''},error:null})
    const r=await GET(new Request('https://site.example/auth/social?code=code&next=%2Fprovider'))
    const u=new URL(r.headers.get('location')!);expect(u.pathname).toBe('/auth/name');expect(u.searchParams.get('next')).toBe('/provider')
  })
  it('preserves team invitation intent',async()=>{
    const r=await GET(new Request('https://site.example/auth/social?code=code&invite=a%2Fb'))
    expect(r.headers.get('location')).toBe('https://site.example/join/a%2Fb')
  })
  it.each(['?code=bad','?error=denied','?token_hash=token&type=recovery'])('handles failure without exposing codes or provider errors: %s',async q=>{
    mocks.exchange.mockResolvedValue({error:{message:'private-provider-error'}})
    const r=await GET(new Request('https://site.example/auth/social'+q))
    expect(r.headers.get('location')).toContain('/login?error=social_failed');expect(r.headers.get('location')).not.toMatch(/private-provider-error|token_hash/)
  })
  it('rejects external return URLs even after successful authentication',async()=>{
    const r=await GET(new Request('https://site.example/auth/social?code=code&next=https://evil.example'))
    expect(r.headers.get('location')).toBe('https://site.example/whatsmedi-ai?view=Today')
  })
  it('does not redirect an unverified session into the workspace',async()=>{
    mocks.user.mockResolvedValue({data:{user:null},error:null})
    expect((await GET(new Request('https://site.example/auth/social?code=code'))).headers.get('location')).toContain('/login?error=social_failed')
  })
})
