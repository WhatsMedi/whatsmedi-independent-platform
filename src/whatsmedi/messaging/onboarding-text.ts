import { createHash } from 'node:crypto'
import { PROVIDER_ONBOARDING_CATEGORIES } from '../provider-experience/provider-type-registry'
import { advanceOnboarding, type OnboardingResult, type OnboardingSession } from './onboarding-state'

export const WHATSAPP_ONBOARDING_NOTICE = 'whatsapp-onboarding-v1'
const categories = () => PROVIDER_ONBOARDING_CATEGORIES.map((item, index) => `${index + 1}. ${item.label}`).join('\n')
const tips = '\nReply HELP for options, RESUME to continue, EDIT to correct details, or STOP to opt out.'
export function onboardingQuestion(session: OnboardingSession): string {
  switch (session.state) {
    case 'FIRST_CONTACT': case 'WELCOME': case 'NAME': return 'What name should we use for your WhatsMedi profile?'
    case 'LANGUAGE': return 'Choose your preferred language: English or Hindi. This guided onboarding currently uses English prompts.'
    case 'ROLE': return 'Are you a health seeker, healthcare provider, MediMitra or developer? Reply SEEKER, PROVIDER, MEDIMITRA or DEVELOPER.'
    case 'CONSENT': return `WhatsMedi will use your profile details to record onboarding progress and reply on WhatsApp. This does not authorise health-record access, marketing or provider services. Notice: ${WHATSAPP_ONBOARDING_NOTICE}. Reply AGREE or DECLINE.`
    case 'ROLE_DETAILS':
      if (session.role === 'provider') {
        if (!session.providerDraft?.categorySlug) return `Which provider category fits your practice/business? Reply with its number or category.\n${categories()}`
        if (!session.providerDraft.organisationName) return 'What is your practice/business name? Do not send licence documents here.'
        return 'What name should your private Digital Space use? Reply SAME to use your practice/business name.'
      }
      if (session.role === 'seeker') return 'Choose your starting point: ASK, FIND CARE, MY CARE or FAMILY. Do not send medical details during onboarding.'
      return 'What is your organisation or project name? Do not send credentials or private documents here.'
    case 'REVIEW': return `Please review:\nName: ${session.name}\nLanguage: ${session.language}\nPath: ${session.role}${session.providerDetails ? `\nCategory: ${session.providerDetails.categorySlug}\nPractice/business: ${session.providerDetails.organisationName}\nDigital Space: ${session.providerDetails.workspaceName}` : `\nStarting preference: ${session.roleDetails?.intent ?? session.roleDetails?.organisation ?? ''}`}\nReply CONFIRM or EDIT. No services or privileged access will be activated by confirmation.`
    case 'ONBOARDING_RECORDED': case 'VERIFY_PENDING': return session.role === 'provider' ? 'Your provider intake is recorded. Verified identity linking, secure credentials and independent review are still required. No service is active yet.' : 'Your intake is recorded. Verified identity linking is still required before personal records or healthcare actions become available.'
    case 'OPTED_OUT': return 'You have opted out. No onboarding messages will be queued. Reply START to explicitly restart onboarding.'
    case 'DECLINED': return 'Onboarding was declined. Reply START if you decide to begin again.'
    default: return 'Your authorised workspace status must be checked independently before any healthcare action.'
  }
}
function response(session: OnboardingSession, eventId: string, reply: string, template = 'onboarding_question'): OnboardingResult {
  const next = { ...session, eventIds: [...session.eventIds, eventId], updatedAt: new Date().toISOString() }
  return { session: next, reply, outbox: { eventId: createHash('sha256').update(`${session.tenantId}:${session.id}:${eventId}`).digest('hex'), status: 'queued', template } }
}

/** Normal text adapter after verified inbound identity resolution. No sender or role creates access authority. */
export function advanceOnboardingText(session: OnboardingSession, eventId: string, raw: string): OnboardingResult {
  if (!eventId || eventId.length > 200) throw new Error('Bounded onboarding event required')
  if (session.eventIds.includes(eventId)) return { session, reply: 'This message was already processed.', outbox: { eventId: createHash('sha256').update(`${session.tenantId}:${session.id}:${eventId}`).digest('hex'), status: 'queued', template: 'duplicate' } }
  if (!raw.trim() || raw.length > 500) return response(session,eventId,'Please use a short reply for this onboarding step. '+onboardingQuestion(session))
  const text = raw.trim(), command = text.toUpperCase()
  if (['STOP', 'UNSUBSCRIBE', 'CANCEL'].includes(command)) return advanceOnboarding(session, { eventId, command: 'opt_out' })
  if (['OPTED_OUT', 'DECLINED'].includes(session.state)) {
    if (command !== 'START') return response(session, eventId, onboardingQuestion(session), 'no_send')
    return response({ ...session, state: 'NAME', consent: undefined, name: undefined, role: undefined, language: undefined, roleDetails: undefined, providerDetails: undefined, providerDraft: undefined, editReturnState: undefined }, eventId, 'Onboarding restarted. '+onboardingQuestion({...session,state:'NAME'}))
  }
  if (['HELP','RESUME','CONTINUE','STATUS'].includes(command)) return response(session,eventId,onboardingQuestion(session)+tips)
  if (['EDIT','CORRECT','BACK'].includes(command)) return response(session,eventId,'Choose EDIT NAME, EDIT LANGUAGE, EDIT ROLE or EDIT DETAILS. Other valid answers will be kept.')
  if ((command === 'EDIT NAME' && !session.name) || (command === 'EDIT LANGUAGE' && !session.language)) return response(session,eventId,onboardingQuestion(session))
  if (command === 'EDIT NAME' || command === 'EDIT LANGUAGE') return response({...session,state:command === 'EDIT NAME'?'NAME':'LANGUAGE',editReturnState:session.editReturnState ?? session.state},eventId,command === 'EDIT NAME'?'What name should we use?':'Choose English or Hindi.')
  if (command === 'EDIT ROLE') return response({...session,state:'ROLE',role:undefined,consent:undefined,roleDetails:undefined,providerDetails:undefined,providerDraft:undefined,editReturnState:undefined},eventId,onboardingQuestion({...session,state:'ROLE'}))
  if (command === 'EDIT DETAILS' && session.consent?.necessary) return response({...session,state:'ROLE_DETAILS',roleDetails:undefined,providerDetails:undefined,providerDraft:undefined,editReturnState:undefined},eventId,onboardingQuestion({...session,state:'ROLE_DETAILS',providerDraft:undefined}))
  if (session.state === 'FIRST_CONTACT' || session.state === 'WELCOME') return response({...session,state:'NAME'},eventId,'Welcome to WhatsMedi — Healthcare on WhatsApp. '+onboardingQuestion({...session,state:'NAME'})+tips)
  let result: OnboardingResult
  try {
    if (session.state === 'NAME') result=advanceOnboarding(session,{eventId,name:text})
    else if (session.state === 'LANGUAGE') {
      const language = /^(english|en|1)$/i.test(text) ? 'English' : /^(hindi|hi|2|हिन्दी|हिंदी)$/i.test(text) ? 'Hindi' : null
      if (!language) return response(session,eventId,onboardingQuestion(session))
      result=advanceOnboarding(session,{eventId,language})
    } else if (session.state === 'ROLE') {
      const role = /^(seeker|patient|health seeker|1)$/i.test(text) ? 'seeker' : /^(provider|doctor|clinic|healthcare provider|2)$/i.test(text) ? 'provider' : /^(medimitra|3)$/i.test(text) ? 'medimitra' : /^(developer|4)$/i.test(text) ? 'developer' : null
      if (!role) return response(session,eventId,onboardingQuestion(session))
      result=advanceOnboarding(session,{eventId,role})
    } else if (session.state === 'CONSENT') {
      if (command === 'DECLINE' || command === 'NO') return advanceOnboarding(session,{eventId,command:'decline'})
      if (command !== 'AGREE' && command !== 'YES') return response(session,eventId,onboardingQuestion(session))
      result=advanceOnboarding(session,{eventId,consent:{necessary:true,messaging:true,noticeVersion:WHATSAPP_ONBOARDING_NOTICE}})
    } else if (session.state === 'ROLE_DETAILS' && session.role === 'provider') {
      const draft={...session.providerDraft}
      if (!draft.categorySlug) {
        const category=PROVIDER_ONBOARDING_CATEGORIES.find((item,index)=>String(index+1)===text || item.slug===text.toLowerCase() || item.label.toLowerCase()===text.toLowerCase() || item.slug===`${text.toLowerCase()}s`)
        if (!category) return response(session,eventId,onboardingQuestion(session))
        draft.categorySlug=category.slug
      } else if (!draft.organisationName) draft.organisationName=text.slice(0,160)
      else {
        draft.workspaceName=command==='SAME'?draft.organisationName:text.slice(0,160)
        result=advanceOnboarding(session,{eventId,providerDetails:draft})
        return {...result,reply:onboardingQuestion(result.session)}
      }
      const next={...session,providerDraft:draft}
      return response(next,eventId,onboardingQuestion(next))
    } else if (session.state === 'ROLE_DETAILS') {
      if (session.role === 'seeker' && !['ASK','FIND CARE','MY CARE','FAMILY'].includes(command)) return response(session,eventId,onboardingQuestion(session))
      result=advanceOnboarding(session,{eventId,roleDetails:session.role==='seeker'?{intent:command}:{organisation:text.slice(0,160)}})
    } else if (session.state === 'REVIEW') {
      if (command !== 'CONFIRM') return response(session,eventId,onboardingQuestion(session))
      return advanceOnboarding(session,{eventId,text:'CONFIRM'})
    } else return response(session,eventId,onboardingQuestion(session))
    if (session.editReturnState && (session.state === 'NAME' || session.state === 'LANGUAGE')) {
      const restored = {...result.session,state:session.editReturnState,editReturnState:undefined}
      return {...result,session:restored,reply:onboardingQuestion(restored)}
    }
    return {...result,reply:onboardingQuestion(result.session)}
  } catch { return response(session,eventId,'Those details could not be accepted. '+onboardingQuestion(session)) }
}
