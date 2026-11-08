import {beforeEach,describe,expect,it,vi} from 'vitest'
import {GET} from './route'
const fetcher=vi.fn()
beforeEach(()=>{vi.stubGlobal('fetch',fetcher);fetcher.mockReset();process.env.NEXT_PUBLIC_SUPABASE_URL='https://project.supabase.co';process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY='publishable-test-key'})
describe('configured sign-in provider availability',()=>{
  it('returns only configured provider booleans without exposing provider settings or keys',async()=>{
    fetcher.mockResolvedValue(Response.json({external:{google:true,facebook:false,phone:true},secret:'must-not-return'}))
    const r=await GET();expect(await r.json()).toEqual({google:true,facebook:false,whatsapp:false});expect(r.headers.get('cache-control')).toBe('no-store')
  })
  it('does not present unknown configuration as working login',async()=>{
    fetcher.mockResolvedValue(new Response('',{status:500}));expect((await GET()).status).toBe(503)
  })
})
