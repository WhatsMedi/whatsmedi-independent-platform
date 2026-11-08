import {beforeEach,describe,expect,it,vi} from 'vitest'
import {POST} from './route'
const mocks=vi.hoisted(()=>({user:vi.fn(),update:vi.fn(),eq:vi.fn(),save:vi.fn()}))
vi.mock('@/lib/supabase/server',()=>({createClient:async()=>({auth:{getUser:mocks.user},from:()=>({update:mocks.update})})}))
beforeEach(()=>{vi.clearAllMocks();mocks.user.mockResolvedValue({data:{user:{id:'own-user'}},error:null});mocks.update.mockReturnValue({eq:mocks.eq});mocks.eq.mockReturnValue({select:()=>({single:mocks.save})});mocks.save.mockResolvedValue({data:{full_name:'Name'},error:null})})
const request=(body:unknown,origin='https://site.example')=>new Request('https://site.example/api/auth/name?next=%2Fprovider',{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify(body)})
describe('name-only completion',()=>{
  it('writes only the current user name and returns the intended destination',async()=>{
    const r=await POST(request({name:' Name '}));expect(r.status).toBe(200);expect(mocks.update).toHaveBeenCalledWith({full_name:'Name'});expect(mocks.eq).toHaveBeenCalledWith('user_id','own-user');expect(await r.json()).toEqual({destination:'/provider'})
  })
  it.each([{name:''},{name:'x'.repeat(121)},{name:'Name',account_role:'admin'},{name:'Name',user_id:'other'}])('rejects malformed names and extra authority fields: %j',async body=>{expect((await POST(request(body))).status).toBe(400);expect(mocks.update).not.toHaveBeenCalled()})
  it('requires an authenticated same-origin caller',async()=>{
    expect((await POST(request({name:'Name'},'https://evil.example'))).status).toBe(403)
    mocks.user.mockResolvedValue({data:{user:null},error:null});expect((await POST(request({name:'Name'}))).status).toBe(401);expect(mocks.update).not.toHaveBeenCalled()
  })
})
