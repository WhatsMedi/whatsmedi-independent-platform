import { describe, expect, it, vi } from 'vitest';
import { resolveWorkspaceLogin, type VerifiedWorkspaceSession, type WorkspaceLoginPort } from './unified-workspace-login';
import type { WorkspaceMembership } from './unified-workspace-selection';
const id = (n: number) => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
const time = 1000;
const user = id(1);
const session = (overrides: Partial<VerifiedWorkspaceSession> = {}): VerifiedWorkspaceSession => ({
  userId:user, assurance:'aal2', expiresAt:2000, ...overrides,
});
const row = (overrides: Partial<WorkspaceMembership> = {}): WorkspaceMembership => ({
  id:id(2), userId:user, accountId:id(3), role:'pharmacy_owner', status:'active', expiresAt:null, ...overrides,
});
const port = (s: VerifiedWorkspaceSession | null, rows: readonly WorkspaceMembership[]): WorkspaceLoginPort => ({
  verifySession:vi.fn(async()=>s), loadMemberships:vi.fn(async()=>rows),
});
const resolve = (p:WorkspaceLoginPort, requested:string|null=null) => resolveWorkspaceLogin(p,requested,()=>time);
describe('unified workspace login orchestration',()=>{
  it('requires a valid authenticated session before membership lookup',async()=>{
    for(const s of [null,session({expiresAt:time}),session({userId:'bad'}),session({expiresAt:Infinity})]){
      const p=port(s,[row()]); expect(await resolve(p)).toEqual({state:'sign_in_required'});
      expect(p.loadMemberships).not.toHaveBeenCalled();
    }
  });
  it('selects a single assigned workspace with MFA',async()=>{
    const p=port(session(),[row()]);
    expect(await resolve(p)).toEqual({state:'selected',workspace:{membershipId:id(2),accountId:id(3),role:'pharmacy_owner'}});
    expect(p.loadMemberships).toHaveBeenCalledWith(user);
  });
  it('offers multiple workspaces and accepts explicit selection',async()=>{
    const p=port(session(),[row(),row({id:id(4),accountId:id(5)})]);
    expect(await resolve(p)).toMatchObject({state:'choose_workspace',choices:[{membershipId:id(2)},{membershipId:id(4)}]});
    expect(await resolve(p,id(4))).toMatchObject({state:'selected',workspace:{accountId:id(5)}});
  });
  it('denies unknown and malformed requested membership IDs',async()=>{
    for(const requested of [id(9),'bad','https://example.com']) expect(await resolve(port(session(),[row()]),requested)).toEqual({state:'selection_denied'});
  });
  it('requires step-up authentication for business and professional roles',async()=>{
    expect(await resolve(port(session({assurance:'aal1'}),[row()]))).toEqual({state:'step_up_required'});
    expect(await resolve(port(session({assurance:'aal1'}),[row({role:'pharmacist'})]))).toEqual({state:'step_up_required'});
    expect(await resolve(port(session({assurance:'aal1'}),[row({role:'seeker'})]))).toMatchObject({state:'selected'});
  });
  it('denies revoked, expired and foreign memberships on fresh lookup',async()=>{
    for(const r of [row({status:'revoked'}),row({expiresAt:time}),row({userId:id(9)})])
      expect(await resolve(port(session(),[r]),id(2))).toEqual({state:'no_workspace'});
  });
  it('fails closed on storage or verification failure',async()=>{
    const fail=async()=>{throw new Error('private detail')};
    expect(await resolve({verifySession:fail,loadMemberships:async()=>[]})).toEqual({state:'unavailable'});
    expect(await resolve({verifySession:async()=>session(),loadMemberships:fail})).toEqual({state:'unavailable'});
  });
  it('rejects a session that expires during membership lookup',async()=>{
    let now=time; const p=port(session(),[row()]);
    p.loadMemberships=async()=>{now=2000;return [row()]};
    expect(await resolveWorkspaceLogin(p,null,()=>now)).toEqual({state:'sign_in_required'});
  });
});
