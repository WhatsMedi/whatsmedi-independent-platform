/**
 * Review-only seeker notification eligibility. Never sends, queues, or grants
 * authority. Evidence MUST be server-resolved from the authoritative event,
 * booking, recipient binding, consent and approved template registry.
 * Re-evaluate in the claim transaction before dispatch.
 */
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const validId=(value:unknown):value is string=>typeof value==='string'&&uuid.test(value);
const statuses={
  APPOINTMENT_CONFIRMED:'accepted',
  TOKEN_ISSUED:'WAITING',
  TURN_APPROACHING:'WAITING',
  PATIENT_CALLED:'CALLED',
  QUEUE_DELAYED:'WAITING',
  VISIT_COMPLETED:'COMPLETED',
  VISIT_CANCELLED:'CANCELLED',
} as const;
export type OpdNotificationKind=keyof typeof statuses;
type Binding={accountId:string;personId:string;bindingId:string;channelId:string;verified:boolean;active:boolean;recipientType:'seeker'|'provider'};
type Consent={accountId:string;personId:string;bindingId:string;purpose:string;active:boolean;grantedAt:number;expiresAt:number;revision:number};
type Template={accountId:string;channelId:string;kind:OpdNotificationKind;templateId:string;language:'en'|'hi';approved:boolean;utility:boolean};
type Evidence={
 event:{id:string;accountId:string;personId:string;requestId:string;kind:OpdNotificationKind;revision:number;occurredAt:number};
 current:{accountId:string;personId:string;requestId:string;state:string;revision:number;observedAt:number};
 binding:Binding;consent:Consent;template:Template;
};
type Denial={eligible:false;reason:'invalid_evidence'|'scope_mismatch'|'stale_event'|'state_changed'|'recipient_unverified'|'consent_missing'|'template_unapproved'};
export type OpdNotificationDecision=Denial|{eligible:true;intent:{
 commandKey:string;eventId:string;accountId:string;recipientBindingReference:string;channelIdentityId:string;
 templateId:string;language:'en'|'hi';consentRevision:number;eventRevision:number;
 deliveryClaimed:false;
}};
const deny=(reason:Denial['reason']):Denial=>({eligible:false,reason});
const revision=(v:number)=>Number.isSafeInteger(v)&&v>0;
const instant=(v:number)=>Number.isSafeInteger(v)&&v>0;
/** Short-lived operational intent only. Initial conservative thresholds, not a platform SLA. */
export function prepareOpdNotification(e:Evidence,now:number):OpdNotificationDecision {
 const {event,current,binding,consent,template}=e;
 if(!instant(now)||!validId(event.id)||!validId(event.accountId)||!validId(event.personId)||!validId(event.requestId)||
 !Object.hasOwn(statuses,event.kind)||!revision(event.revision)||!revision(current.revision)||!instant(event.occurredAt)||!instant(current.observedAt))return deny('invalid_evidence');
 if([current.accountId,binding.accountId,consent.accountId,template.accountId].some(v=>v!==event.accountId)||
 [current.personId,binding.personId,consent.personId].some(v=>v!==event.personId)||current.requestId!==event.requestId||
 consent.bindingId!==binding.bindingId||template.channelId!==binding.channelId)return deny('scope_mismatch');
 if(event.occurredAt>now||now-event.occurredAt>300000||current.observedAt>now||now-current.observedAt>60000||current.observedAt<event.occurredAt)return deny('stale_event');
 if(current.revision!==event.revision||current.state!==statuses[event.kind])return deny('state_changed');
 if(binding.recipientType!=='seeker'||binding.verified!==true||binding.active!==true||!validId(binding.bindingId)||!validId(binding.channelId))return deny('recipient_unverified');
 if(consent.purpose!=='opd_whatsapp_updates'||consent.active!==true||!instant(consent.grantedAt)||!instant(consent.expiresAt)||consent.grantedAt>event.occurredAt||consent.expiresAt<=now||!revision(consent.revision))return deny('consent_missing');
 if(template.approved!==true||template.utility!==true||template.kind!==event.kind||!validId(template.templateId)||!['en','hi'].includes(template.language))return deny('template_unapproved');
 return {eligible:true,intent:{
 commandKey:'opd-notify:'+event.id, eventId:event.id, accountId:event.accountId,
 recipientBindingReference:binding.bindingId,channelIdentityId:binding.channelId,
 templateId:template.templateId,language:template.language,consentRevision:consent.revision,eventRevision:event.revision,deliveryClaimed:false
 }};
}
