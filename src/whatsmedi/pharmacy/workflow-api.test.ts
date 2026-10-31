import { describe,it,expect,vi } from 'vitest';
import { createWorkflowHandler } from './workflow-api';
process.env.NEXT_PUBLIC_SITE_URL='http://localhost:3101';
const command=()=>new Request('http://localhost:3101/api/pharmacy',{method:'POST',headers:{origin:'http://localhost:3101','Idempotency-Key':'synthetic-key'},body:JSON.stringify({pharmacyId:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',operation:'create',payload:{}})});
describe('Workflow HTTP security boundary',()=>{
  it('fails closed before identity, persistence or mutation when native readiness is absent',async()=>{
    const resolve=vi.fn();expect((await createWorkflowHandler(resolve,async()=>false)(command())).status).toBe(503);expect(resolve).not.toHaveBeenCalled();
  });
  it('rejects caller role/account/assurance overrides before datastore use',async()=>{
    const resolve=vi.fn();const r=new Request('http://localhost:3101/api/pharmacy',{method:'POST',headers:{origin:'http://localhost:3101','Idempotency-Key':'synthetic-key'},body:JSON.stringify({pharmacyId:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',operation:'create',payload:{role:'admin'}})});
    expect((await createWorkflowHandler(resolve,async()=>true)(r)).status).toBe(403);expect(resolve).not.toHaveBeenCalled();
  });
  it('rejects cross-origin commands',async()=>{
    const r=new Request('http://local.invalid/api/pharmacy',{method:'POST',headers:{origin:'https://foreign.invalid'},body:'{}'});
    expect((await createWorkflowHandler(vi.fn(),async()=>true)(r)).status).toBe(403);
  });
});
