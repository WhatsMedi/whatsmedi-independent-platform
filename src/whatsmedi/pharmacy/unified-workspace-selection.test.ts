import { describe, expect, it } from 'vitest';
import { selectableWorkspaces, selectWorkspace, type WorkspaceMembership } from './unified-workspace-selection';

const id = (n: number) => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
const now = 1000;
const user = id(1);
const row = (overrides: Partial<WorkspaceMembership> = {}): WorkspaceMembership => ({
  id: id(2), userId: user, accountId: id(3), role: 'pharmacy_owner',
  status: 'active', expiresAt: null, ...overrides,
});
describe('offline workspace selection (not authorization)', () => {
  it('lists explicitly assigned roles across distinct accounts', () => {
    const rows = [row(), row({id:id(4),accountId:id(5)}), row({id:id(6),role:'pharmacist'})];
    expect(selectableWorkspaces(user,rows,now)).toHaveLength(3);
    expect(selectWorkspace(user,rows,id(4),now)).toEqual({membershipId:id(4),accountId:id(5),role:'pharmacy_owner'});
  });
  it('denies another user and an unassigned workspace', () => {
    expect(selectWorkspace(user,[row({userId:id(9)})],id(2),now)).toBeNull();
    expect(selectWorkspace(user,[row()],id(9),now)).toBeNull();
  });
  it('excludes revoked, suspended and pending assignments', () => {
    for (const status of ['revoked','suspended','pending'] as const)
      expect(selectableWorkspaces(user,[row({status})],now)).toEqual([]);
  });
  it('excludes expired and invalid expiration timestamps', () => {
    for (const expiresAt of [now-1,now,NaN,Infinity])
      expect(selectableWorkspaces(user,[row({expiresAt})],now)).toEqual([]);
    expect(selectableWorkspaces(user,[row({expiresAt:now+1})],now)).toHaveLength(1);
  });
  it('rejects duplicate membership ids and conflicting account-role rows', () => {
    expect(selectableWorkspaces(user,[row(),row()],now)).toEqual([]);
    expect(selectableWorkspaces(user,[row(),row({id:id(9)})],now)).toEqual([]);
  });
  it('does not allow machine or unknown roles as human workspaces', () => {
    for (const role of ['ai_agent','unknown'])
      expect(selectableWorkspaces(user,[row({role:role as WorkspaceMembership['role']})],now)).toEqual([]);
  });
  it('rejects invalid identity, account and time inputs', () => {
    expect(selectableWorkspaces('bad',[row()],now)).toEqual([]);
    expect(selectableWorkspaces(user,[row({accountId:'bad'})],now)).toEqual([]);
    expect(selectableWorkspaces(user,[row()],NaN)).toEqual([]);
  });
  it('re-evaluates selection after membership revocation', () => {
    expect(selectWorkspace(user,[row()],id(2),now)).not.toBeNull();
    expect(selectWorkspace(user,[row({status:'revoked'})],id(2),now)).toBeNull();
  });
});
