import { beforeEach, describe, expect, it, vi } from 'vitest'
import { readPersonalRecords } from './personal-records'
const state = vi.hoisted(() => ({ authorize: vi.fn(), tables: {} as Record<string, Record<string, unknown>[]>, calls: [] as unknown[][], fail: '' }))
vi.mock('@/lib/auth/seeker', () => ({ requireAuthenticatedSeeker: state.authorize }))
vi.mock('@/lib/flows/admin-client', () => ({supabaseAdmin: () => ({from(table: string) {
  state.calls.push(['from', table]); const filters: [string,string][]=[]
  const query = {
    select(columns:string) {state.calls.push(['select',table,columns]);return query},
    eq(column:string,value:string) {filters.push([column,value]);return query},
    order() {return query},limit() {return query},
    then(resolve:(value:unknown)=>unknown) {
      const data=(state.tables[table]??[]).filter(row=>filters.every(([column,value])=>row[column]===value))
      return Promise.resolve(resolve({data,error:state.fail===table?{message:'private-db-error'}:null}))
    },
  };return query
} })}))
beforeEach(()=>{state.authorize.mockReset().mockResolvedValue({accountId:'a',personId:'p',authUserId:'u'});state.tables={};state.calls=[];state.fail=''})
describe('personal health and care record projection',()=>{
  it('scopes every health source to the authorised person and account and excludes raw file locations',async()=>{
    state.tables.whatsmedi_health_conditions=[
      {id:'own',account_id:'a',person_id:'p',display_text:'Recorded condition',status:'active',source:'self_reported',verification_status:'unverified',recorded_at:'2026-11-07T00:00:00Z'},
      {id:'other-person',account_id:'a',person_id:'other',display_text:'Private'},
      {id:'other-account',account_id:'other',person_id:'p',display_text:'Private'},
    ]
    state.tables.whatsmedi_health_documents=[{id:'doc',account_id:'a',person_id:'p',title:'Report',extraction_status:'completed',source:'imported',verification_status:'unverified',storage_reference:'secret-bucket-path'}]
    const result=await readPersonalRecords('health')
    expect(result.groups[0].items).toHaveLength(1)
    expect(result.groups[0].items[0]).toMatchObject({id:'own',verification:'unverified'})
    expect(JSON.stringify(result)).not.toMatch(/other-person|other-account|secret-bucket|storage_reference|account_id|person_id/)
  })
  it('preserves pending care status without inventing confirmation or completion',async()=>{
    state.tables.whatsmedi_appointments=[{id:'appointment',account_id:'a',person_id:'p',appointment_type:'consultation',status:'pending',scheduled_at:'2026-11-08T10:00:00Z'}]
    expect((await readPersonalRecords('care')).groups.find(group=>group.id==='appointments')?.items[0]).toMatchObject({status:'pending',title:'consultation'})
  })
  it('fails before any data read when authentication or consent is denied',async()=>{
    state.authorize.mockRejectedValue(new Error('consent required'))
    await expect(readPersonalRecords('health')).rejects.toThrow('consent required')
    expect(state.calls).toEqual([])
  })
  it('never converts a missing source into a successful empty record',async()=>{
    state.fail='whatsmedi_health_documents'
    await expect(readPersonalRecords('health')).rejects.toThrow('Personal records unavailable')
  })
  it('reports truncation and limits each response group',async()=>{
    state.tables.whatsmedi_health_conditions=Array.from({length:101},(_,i)=>({id:String(i),account_id:'a',person_id:'p'}))
    const result=await readPersonalRecords('health')
    expect(result.groups[0].limited).toBe(true)
    expect(result.groups[0].items).toHaveLength(100)
  })
})
