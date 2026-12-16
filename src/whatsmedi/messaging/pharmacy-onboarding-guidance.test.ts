import { describe, expect, it } from 'vitest';
import { pharmacyOnboardingGuidance } from './pharmacy-onboarding-guidance';
import { advanceOnboardingText } from './onboarding-text';
import { isWhatsAppOnboardingStart } from './whatsapp-handoff';
import type { OnboardingSession } from './onboarding-state';
import { PHARMACY_COMMAND_ALIASES } from '../pharmacy/unified-whatsapp-command-proposal';

const origin = 'https://preview.example.invalid';
const session: OnboardingSession = {
  id:'fixture', tenantId:'fixture-account', sender:{channel:'whatsapp',channelUserId:'fixture-sender',dedupeKey:'whatsapp:fixture-sender'},
  state:'ONBOARDING_RECORDED', role:'provider', language:'English',
  consent:{necessary:true,messaging:true,noticeVersion:'whatsapp-onboarding-v1'},
  providerDetails:{categorySlug:'pharmacies',providerType:'PHARMACY',organisationName:'PRIVATE FIXTURE',workspaceName:'PRIVATE WORKSPACE'},
  eventIds:[],updatedAt:'2026-12-16T00:00:00.000Z',
};
describe('pharmacy onboarding guidance — offline',()=>{
  it('recognizes three registration aliases without treating them as authorization',()=>{
    for(const text of PHARMACY_COMMAND_ALIASES['pharmacy.register']) expect(isWhatsAppOnboardingStart(text)).toBe(true);
  });
  it('routes all three language variants of private tasks to the existing login without leaking intake details',()=>{
    for(const capability of ['licence.submit','pharmacist.submit','website.preview','stock.update','stock.import'] as const){
      for(const text of PHARMACY_COMMAND_ALIASES[capability]){
        const reply=pharmacyOnboardingGuidance(session,text,origin);
        expect(reply).toContain(origin+'/login?next=');
        expect(reply).not.toContain('PRIVATE FIXTURE');
        expect(reply).not.toContain('PRIVATE WORKSPACE');
      }
    }
    for(const text of ['pharmacy status','फार्मेसी की स्थिति','pharmacy status dikhao'])
      expect(pharmacyOnboardingGuidance(session,text,origin)).toContain(origin+'/login?next=');
  });
  it('blocks publication, QR issuance and commerce without generating links',()=>{
    for(const capability of ['website.publish','qr.generate','medicine.order','medicine.payment','medicine.delivery'] as const){
      for(const text of PHARMACY_COMMAND_ALIASES[capability]){
        const reply=pharmacyOnboardingGuidance(session,text,origin);
        expect(reply).not.toBeNull();
        expect(reply).not.toContain('https://');
      }
    }
  });
  it('denies inactive consent, unrelated roles, unfinished intake and invalid origins',()=>{
    for(const candidate of [
      {...session,state:'OPTED_OUT' as const},
      {...session,state:'ROLE_DETAILS' as const},
      {...session,consent:undefined},
      {...session,consent:{...session.consent!,messaging:false}},
      {...session,providerDetails:{...session.providerDetails!,providerType:'CLINIC' as const}},
    ]) expect(pharmacyOnboardingGuidance(candidate,'update stock',origin)).toBeNull();
    for(const target of [undefined,'http://preview.example.invalid','https://user:pass@preview.example.invalid','https://preview.example.invalid/path'])
      expect(pharmacyOnboardingGuidance(session,'update stock',target)).toBeNull();
    expect(pharmacyOnboardingGuidance(session,'update stock with private customer details',origin)).toBeNull();
  });
  it('uses the existing onboarding receipt without changing state, role or consent',()=>{
    const result=advanceOnboardingText(session,'event-1','update stock',origin);
    expect(result.reply).toContain(origin+'/login?next=');
    expect(result.session).toMatchObject({state:session.state,role:session.role,consent:session.consent,eventIds:['event-1']});
    expect(result.outbox.template).toBe('onboarding_question');
    expect(advanceOnboardingText(result.session,'event-1','update stock',origin).outbox.template).toBe('duplicate');
  });
});
