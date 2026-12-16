import { describe, expect, it } from 'vitest';
import { PHARMACY_MVP_ROLES, PHARMACY_MVP_CAPABILITIES } from './unified-mvp-catalogue';
import { buildWorkspaceDashboard, WORKSPACE_LABELS } from './unified-dashboard-model';
import type { WorkspaceSelection } from './unified-workspace-selection';
import type { WorkspaceLoginResult } from './unified-workspace-login';

const login = (role: WorkspaceSelection['role']): WorkspaceLoginResult => ({
  state:'selected', workspace:{role,accountId:'synthetic-account',membershipId:'synthetic-membership'},
});

describe('unified dashboard presentation',()=>{
  it('covers all 12 human roles',()=>{
    const roles=PHARMACY_MVP_ROLES.filter((r):r is WorkspaceSelection['role']=>r!=='ai_agent');
    expect(Object.keys(WORKSPACE_LABELS)).toHaveLength(12);
    for(const role of roles) expect(buildWorkspaceDashboard(login(role))).toMatchObject({state:'preview',title:WORKSPACE_LABELS[role]});
  });
  it('projects only role-matched catalogue capabilities',()=>{
    for(const role of Object.keys(WORKSPACE_LABELS) as WorkspaceSelection['role'][]){
      const model=buildWorkspaceDashboard(login(role));
      if(model.state!=='preview') throw new Error('Expected preview');
      for(const tile of model.tiles){
        expect(PHARMACY_MVP_CAPABILITIES[tile.id].roles).toContain(role);
        expect(PHARMACY_MVP_CAPABILITIES[tile.id].phase).not.toBe('DEFERRED');
        expect(tile.availability).toBe('not_connected');
      }
    }
  });
  it('keeps professional review exclusive to the pharmacist catalogue',()=>{
    const model=buildWorkspaceDashboard(login('pharmacy_owner'));
    expect(model.state==='preview' && model.tiles.some(t=>t.id==='prescription.review')).toBe(false);
    const pharmacist=buildWorkspaceDashboard(login('pharmacist'));
    expect(pharmacist.state==='preview' && pharmacist.tiles.some(t=>t.id==='prescription.review')).toBe(true);
  });
  it('does not display medicine ordering, payment or delivery as available',()=>{
    for(const role of Object.keys(WORKSPACE_LABELS) as WorkspaceSelection['role'][]){
      const model=buildWorkspaceDashboard(login(role));
      if(model.state==='preview') expect(model.tiles.filter(t=>t.id.startsWith('medicine.'))).toEqual([]);
    }
  });
  it('denies incomplete login states and unknown roles',()=>{
    for(const state of ['sign_in_required','unavailable','no_workspace','selection_denied','step_up_required'] as const)
      expect(buildWorkspaceDashboard({state})).toEqual({state:'unavailable'});
    expect(buildWorkspaceDashboard({state:'choose_workspace',choices:[]})).toEqual({state:'unavailable'});
    for(const role of ['ai_agent','unknown','__proto__']) expect(buildWorkspaceDashboard(login(role as WorkspaceSelection['role']))).toEqual({state:'unavailable'});
  });
  it('does not expose membership or account identifiers',()=>{
    const json=JSON.stringify(buildWorkspaceDashboard(login('pharmacy_owner')));
    expect(json).not.toContain('synthetic-account');
    expect(json).not.toContain('synthetic-membership');
  });
});
