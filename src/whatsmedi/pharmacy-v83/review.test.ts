import {describe,it,expect} from 'vitest';
import {roles,p0,stages,nextSyntheticStage,roleEntry,productionDecision,parseSyntheticStock,type Stage} from './review';
describe('V8.3 isolated review foundation',()=>{
 it('lists 25 unique stakeholder IDs and 25 P0 audit entries',()=>{
  expect(roles.length).toBe(25);expect(new Set(roles.map(r=>r[0])).size).toBe(25);expect(p0.length).toBe(25);
 });
 it('grants no authority to any selected role',()=>{
  for(const r of roles)expect(roleEntry(r[0])?.authorityGranted).toBe(false);expect(roleEntry('admin')).toBeNull();expect(productionDecision().allowed).toBe(false);
 });
 it('progresses synthetic stages without skipping',()=>{
  let state:Stage='DRAFT';for(const expected of stages.slice(1)){state=nextSyntheticStage(state,'advance').state;expect(state).toBe(expected);}
  expect(nextSyntheticStage(state,'advance').state).toBe('CLOSED');
 });
 it('does not advance failed or cancelled scenarios',()=>{
  for(const e of ['cancel','wrong-item','expired-quote','carrier-failure'] as const)expect(nextSyntheticStage('QUOTE_READY',e).state).toBe('QUOTE_READY');
 });
 it('validates synthetic stock and rejects duplicate, invalid or non-demo rows atomically',()=>{
  const h='brand,generic,manufacturer,quantity\n',row='DEMO A,DEMO B,DEMO C,12';
  expect(parseSyntheticStock(h+row).rows).toHaveLength(1);
  for(const data of [h+row+'\n'+row,h+'A,B,C,12',h+'DEMO A,DEMO B,DEMO C,-1',h+row+'\nDEMO X,DEMO Y,DEMO Z,abc','wrong header']){
   const r=parseSyntheticStock(data);expect(r.rows).toHaveLength(0);expect(r.errors.length).toBeGreaterThan(0);
  }
 });
});
