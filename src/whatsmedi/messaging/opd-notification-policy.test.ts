import { describe,expect,it } from 'vitest';
import { prepareOpdNotification, type OpdNotificationKind } from './opd-notification-policy';
const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const now=1800000000000;
function evidence(kind:OpdNotificationKind='TOKEN_ISSUED',state='WAITING'):Parameters<typeof prepareOpdNotification>[0]{
 return {
 event:{id:id(1),accountId:id(2),personId:id(3),requestId:id(4),kind,revision:5,occurredAt:now-2000},
 current:{accountId:id(2),personId:id(3),requestId:id(4),state,revision:5,observedAt:now-1000},
 binding:{accountId:id(2),personId:id(3),bindingId:id(5),channelId:id(6),verified:true,active:true,recipientType:'seeker'},
 consent:{accountId:id(2),personId:id(3),bindingId:id(5),purpose:'opd_whatsapp_updates',active:true,grantedAt:now-10000,expiresAt:now+10000,revision:2},
 template:{accountId:id(2),channelId:id(6),kind,templateId:id(7),language:'en',approved:true,utility:true}
 };
}
describe('OPD notification no-send eligibility candidate',()=>{
 it.each([
 ['APPOINTMENT_CONFIRMED','accepted'],['TOKEN_ISSUED','WAITING'],['TURN_APPROACHING','WAITING'],['PATIENT_CALLED','CALLED'],['QUEUE_DELAYED','WAITING'],['VISIT_COMPLETED','COMPLETED'],['VISIT_CANCELLED','CANCELLED']
 ] as const)('allows only matching current state for %s',(kind,state)=>{
 expect(prepareOpdNotification(evidence(kind,state),now).eligible).toBe(true);
 expect(prepareOpdNotification(evidence(kind,'wrong'),now)).toEqual({eligible:false,reason:'state_changed'});
 });
 it('produces a deterministic command and no message content or delivery claim',()=>{
 const e=evidence(),result=prepareOpdNotification(e,now);
 expect(result).toEqual(prepareOpdNotification(e,now));
 expect(result).toEqual({eligible:true,intent:{commandKey:'opd-notify:'+id(1),eventId:id(1),accountId:id(2),recipientBindingReference:id(5),channelIdentityId:id(6),templateId:id(7),language:'en',consentRevision:2,eventRevision:5,deliveryClaimed:false}});
 });
 it('rejects cross-account and cross-patient evidence',()=>{
 const e=evidence();e.binding.accountId=id(99);expect(prepareOpdNotification(e,now)).toEqual({eligible:false,reason:'scope_mismatch'});
 const other=evidence();other.consent.personId=id(99);expect(prepareOpdNotification(other,now).eligible).toBe(false);
 const channel=evidence();channel.template.channelId=id(99);expect(prepareOpdNotification(channel,now).eligible).toBe(false);
 });
 it('rejects provider, inactive or unverified recipient',()=>{
 const e=evidence();e.binding.recipientType='provider';expect(prepareOpdNotification(e,now).eligible).toBe(false);
 const x=evidence();x.binding.active=false;expect(prepareOpdNotification(x,now).eligible).toBe(false);
 const y=evidence();y.binding.verified=false;expect(prepareOpdNotification(y,now).eligible).toBe(false);
 });
 it('rejects revoked, expired, wrong-purpose and late consent',()=>{
 const e=evidence();e.consent.active=false;expect(prepareOpdNotification(e,now).eligible).toBe(false);
 const x=evidence();x.consent.expiresAt=now;expect(prepareOpdNotification(x,now).eligible).toBe(false);
 const y=evidence();y.consent.purpose='booking';expect(prepareOpdNotification(y,now).eligible).toBe(false);
 const z=evidence();z.consent.grantedAt=now-1000;expect(prepareOpdNotification(z,now).eligible).toBe(false);
 });
 it('rejects unapproved and mismatched templates',()=>{
 const e=evidence();e.template.approved=false;expect(prepareOpdNotification(e,now).eligible).toBe(false);
 const x=evidence();x.template.utility=false;expect(prepareOpdNotification(x,now).eligible).toBe(false);
 const y=evidence();y.template.kind='PATIENT_CALLED';expect(prepareOpdNotification(y,now).eligible).toBe(false);
 });
 it('rejects stale events and changed revisions',()=>{
 const e=evidence();e.event.occurredAt=now-300001;expect(prepareOpdNotification(e,now).eligible).toBe(false);
 const x=evidence();x.current.observedAt=now-61000;expect(prepareOpdNotification(x,now).eligible).toBe(false);
 const y=evidence();y.current.revision=6;expect(prepareOpdNotification(y,now).eligible).toBe(false);
 const z=evidence();z.event.occurredAt=now+1;expect(prepareOpdNotification(z,now).eligible).toBe(false);
 });
});
