import {describe,it,expect} from 'vitest';
import {buildWhatsMediFormTemplates} from './whatsmedi-form-templates';
import {WHATSMEDI_FORM_CATALOG} from './whatsmedi-form-catalog';
import {validateFlowForActivation} from './validate';
describe('WhatsMedi request form library',()=>{
 it('has unique forms and keyword triggers',()=>{
  const forms=buildWhatsMediFormTemplates();expect(new Set(forms.map(f=>f.slug)).size).toBe(WHATSMEDI_FORM_CATALOG.length)
  expect(new Set(forms.map(f=>JSON.stringify(f.trigger_config))).size).toBe(forms.length)
 })
 for(const form of buildWhatsMediFormTemplates()) it(`validates ${form.slug}`,()=>{
  expect(validateFlowForActivation({...form,trigger_config:form.trigger_config as Record<string,unknown>},form.nodes.map(n=>({...n,config:n.config as Record<string,unknown>}))).filter(i=>i.severity==='error')).toEqual([])
 })
 it('keeps pharmacy fulfilment subject to secure handoff and pharmacist review',()=>{
  const f=buildWhatsMediFormTemplates().find(f=>f.slug==='whatsmedi_form_prescription_order')!
  expect(f.nodes.some(n=>n.node_type==='collect_input')).toBe(false)
  const handoffs=f.nodes.filter(n=>n.node_type==='handoff');expect(handoffs.length).toBeGreaterThan(0)
  expect(handoffs.every(n=>JSON.stringify(n.config).includes('pharmacist review'))).toBe(true)
 })
})
