import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { PersonalRecordsPanel, validPersonalRecords } from './personal-records'
vi.stubGlobal('React', React)
describe('personal records UI boundary',()=>{
  it('keeps health and care panels distinct and starts without invented records',()=>{
    const health=renderToStaticMarkup(<PersonalRecordsPanel view="health" />)
    const care=renderToStaticMarkup(<PersonalRecordsPanel view="care" />)
    expect(health).toContain('My Health');expect(care).toContain('My Care')
    expect(health).toContain('Loading your authorised records')
    expect(health).not.toContain('No records returned')
    expect(care).not.toContain('Booking confirmed')
  })
  it('rejects malformed server responses and data for the wrong view',()=>{
    const valid={view:'health',generatedAt:'2026-11-07T00:00:00Z',groups:[{id:'x',label:'Conditions',limited:false,items:[{id:'c',title:'Condition',status:'active',source:'self_reported',recordedAt:null}]}]}
    expect(validPersonalRecords(valid,'health')).toBe(true)
    expect(validPersonalRecords(valid,'care')).toBe(false)
    expect(validPersonalRecords({...valid,groups:[{items:[{}]}]},'health')).toBe(false)
  })
})
