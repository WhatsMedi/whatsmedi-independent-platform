import { describe, expect, it } from 'vitest';
import { buildPharmacyControlTower, CONTROL_TOWER_MODULES } from './control-tower-model';
import type { WorkspaceLoginResult } from './unified-workspace-login';
import type { WorkspaceSelection } from './unified-workspace-selection';
const now = 100000000;
const login = (role: WorkspaceSelection['role']): WorkspaceLoginResult => ({
  state:'selected',workspace:{role,accountId:'account-a',membershipId:'synthetic-membership'},
});
const record = { accountId:'account-a',module:'registration',status:'verified',observedAt:now } as const;

describe('account-scoped pharmacy control tower preview',()=>{
  it('keeps missing evidence unknown and never interprets it as zero activity',()=>{
    expect(buildPharmacyControlTower(login('admin'),[],now)).toMatchObject({
      state:'preview',observed:0,verified:0,unknown:8,releaseAuthorized:false,
    });
  });
  it('counts current module evidence without leaking account or membership identifiers',()=>{
    const result=buildPharmacyControlTower(login('management'),[record,{...record,module:'licence',status:'pending'},{...record,module:'stock',status:'blocked'}],now);
    expect(result).toMatchObject({state:'preview',observed:3,verified:1,pending:1,blocked:1,unknown:5,releaseAuthorized:false});
    expect(JSON.stringify(result)).not.toContain('account-a');
    expect(JSON.stringify(result)).not.toContain('synthetic-membership');
  });
  it('rejects cross-account evidence and unselected or unauthorized workspaces',()=>{
    expect(buildPharmacyControlTower(login('admin'),[{...record,accountId:'account-b'}],now)).toEqual({state:'unavailable'});
    for(const role of ['seeker','pharmacy_owner','pharmacist','finance','super_admin'] as const)
      expect(buildPharmacyControlTower(login(role),[record],now)).toEqual({state:'unavailable'});
    expect(buildPharmacyControlTower({state:'sign_in_required'},[record],now)).toEqual({state:'unavailable'});
  });
  it('marks stale, future and duplicate evidence unknown',()=>{
    for(const [records,reason] of [
      [[{...record,observedAt:now-86400001}],'stale_evidence'],
      [[{...record,observedAt:now+1}],'invalid_evidence'],
      [[record,record],'conflicting_evidence'],
    ] as const){
      expect(buildPharmacyControlTower(login('admin'),records,now)).toMatchObject({
        observed:0,unknown:8,modules:expect.arrayContaining([{module:'registration',state:'unknown',reason}]),
      });
    }
  });
  it('does not grant release even when every module has current verified evidence',()=>{
    const result=buildPharmacyControlTower(login('management'),CONTROL_TOWER_MODULES.map(module=>({...record,module})),now);
    expect(result).toMatchObject({observed:8,verified:8,unknown:0,releaseAuthorized:false});
  });
});
