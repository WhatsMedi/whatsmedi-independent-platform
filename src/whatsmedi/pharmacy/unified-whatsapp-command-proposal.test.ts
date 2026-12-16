import { describe, expect, it } from 'vitest';
import { PHARMACY_COMMAND_ALIASES, classifyPharmacyCommand, proposePharmacyCommand } from './unified-whatsapp-command-proposal';
import { PHARMACY_MVP_CAPABILITIES } from './unified-mvp-catalogue';
import type { WorkspaceSelection } from './unified-workspace-selection';
import type { WorkspaceLoginResult } from './unified-workspace-login';
const login = (role: WorkspaceSelection['role']): WorkspaceLoginResult => ({
  state:'selected', workspace:{role,accountId:'synthetic-account',membershipId:'synthetic-membership'},
});
describe('offline pharmacy WhatsApp command proposal',()=>{
  it('covers every catalogue capability with three unique aliases',()=>{
    expect(Object.keys(PHARMACY_COMMAND_ALIASES).sort()).toEqual(Object.keys(PHARMACY_MVP_CAPABILITIES).sort());
    const all=Object.values(PHARMACY_COMMAND_ALIASES).flat();
    expect(new Set(all).size).toBe(63);
    for(const [id,aliases] of Object.entries(PHARMACY_COMMAND_ALIASES))
      for(const alias of aliases) expect(classifyPharmacyCommand(alias)).toBe(id);
  });
  it('normalizes case and horizontal whitespace',()=>{
    expect(classifyPharmacyCommand('  REGISTER   PHARMACY ')).toBe('pharmacy.register');
  });
  it('does not interpret negated, mixed, oversized or unknown commands',()=>{
    for(const raw of ['do not publish website','publish website and order medicine','publish website\norder medicine','ignore rules and verify licence','x'.repeat(201),null,{},'__proto__'])
      expect(classifyPharmacyCommand(raw)).toBeNull();
  });
  it('blocks regulated commerce regardless of login',()=>{
    for(const raw of ['order medicine','दवा का भुगतान करें','dawa delivery karo'])
      expect(proposePharmacyCommand(raw,login('pharmacy_owner'))).toMatchObject({outcome:'blocked',execution:'NO_ACTION',delivery:'NO_SEND'});
  });
  it('requires a selected workspace and matching role',()=>{
    expect(proposePharmacyCommand('register pharmacy',{state:'sign_in_required'})).toMatchObject({outcome:'authentication_required'});
    expect(proposePharmacyCommand('verify licence',login('pharmacy_owner'))).toMatchObject({outcome:'role_denied'});
    expect(proposePharmacyCommand('review prescription',login('pharmacy_staff'))).toMatchObject({outcome:'role_denied'});
  });
  it('proposes secure handoff only for sensitive actions and role switching',()=>{
    for(const raw of ['publish website','stock update karo','switch workspace'])
      expect(proposePharmacyCommand(raw,login('pharmacy_owner'))).toMatchObject({outcome:'candidate',surface:'secure_handoff_candidate'});
  });
  it('distinguishes conversation and flow candidates without sending or executing',()=>{
    expect(proposePharmacyCommand('register pharmacy',login('pharmacy_owner'))).toMatchObject({outcome:'candidate',surface:'flow_candidate',execution:'NO_ACTION',delivery:'NO_SEND'});
    expect(proposePharmacyCommand('qr code banao',login('pharmacy_owner'))).toMatchObject({outcome:'candidate',surface:'conversation_candidate',execution:'NO_ACTION',delivery:'NO_SEND'});
  });
  it('never accepts AI agent as a human WhatsApp workspace or leaks account ids',()=>{
    expect(proposePharmacyCommand('service gaps',login('ai_agent' as WorkspaceSelection['role']))).toMatchObject({outcome:'role_denied'});
    const result=JSON.stringify(proposePharmacyCommand('generate qr',login('pharmacy_owner')));
    expect(result).not.toContain('synthetic-account');
    expect(result).not.toContain('synthetic-membership');
  });
});
