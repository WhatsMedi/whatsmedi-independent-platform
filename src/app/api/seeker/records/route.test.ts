import { beforeEach, describe, expect, it, vi } from 'vitest'
import { GET } from './route'
const read=vi.hoisted(()=>vi.fn())
vi.mock('@/whatsmedi/carenetwork/personal-records',()=>({readPersonalRecords:read}))
vi.mock('@/lib/auth/account',()=>({toErrorResponse:(error:{status?:number})=>Response.json({error:'Access unavailable'},{status:error.status??500})}))
beforeEach(()=>{read.mockReset().mockResolvedValue({view:'health',groups:[]})})
describe('personal records endpoint',()=>{
  it.each(['view=health','view=care'])('reads only an allowed personal view: %s',async query=>{
    const response=await GET(new Request(`https://example.test/api/seeker/records?${query}`))
    expect(response.status).toBe(200);expect(response.headers.get('cache-control')).toBe('no-store')
    expect(read).toHaveBeenCalledWith(query.split('=')[1])
  })
  it.each(['view=family','view=health&view=care','view=health&personId=other','view=care&account_id=other',''])('rejects unsupported views and caller-selected authority: %s',async query=>{
    expect((await GET(new Request(`https://example.test/api/seeker/records?${query}`))).status).toBe(400)
    expect(read).not.toHaveBeenCalled()
  })
  it.each([401,403,500])('preserves private access failure status %i',async status=>{
    read.mockRejectedValue({status})
    const response=await GET(new Request('https://example.test/api/seeker/records?view=health'))
    expect(response.status).toBe(status);expect(response.headers.get('cache-control')).toBe('no-store')
  })
})
