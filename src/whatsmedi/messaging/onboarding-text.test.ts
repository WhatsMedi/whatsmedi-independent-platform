import { describe, expect, it } from 'vitest'
import { createOnboardingSession, normalizeWhatsAppSender } from './onboarding-state'
import { advanceOnboardingText } from './onboarding-text'
const start=()=>createOnboardingSession('tenant',normalizeWhatsAppSender('sender-001'),'session')
function walk(texts:string[]) { let session=start();let last; for(const [i,text] of texts.entries()){last=advanceOnboardingText(session,`message-${i}`,text);session=last.session} return {session,last:last!} }
describe('ordinary WhatsApp onboarding replies',()=>{
  it('records seeker preferences without requesting a medical history or granting health access',()=>{
    const {session,last}=walk(['Hi','Seeker Name','English','SEEKER','AGREE','FIND CARE','CONFIRM'])
    expect(session.state).toBe('ONBOARDING_RECORDED');expect(session.roleDetails).toEqual({intent:'FIND CARE'})
    expect(last.reply).toContain('Secure identity linking');expect(last.reply).not.toContain('workspace is ready')
  })
  it('collects provider category, organisation and Digital Space through separate chat turns',()=>{
    const {session,last}=walk(['Hi','Provider Name','English','PROVIDER','AGREE','3','Example Clinic','SAME','CONFIRM'])
    expect(session.providerDetails).toEqual({categorySlug:'clinics',providerType:'CLINIC',organisationName:'Example Clinic',workspaceName:'Example Clinic'})
    expect(session.state).toBe('ONBOARDING_RECORDED');expect(last.reply).toContain('independent review')
  })
  it('resumes the exact outstanding question without advancing or losing previous answers',()=>{
    const {session}=walk(['Hi','Provider Name','English','PROVIDER','AGREE','3'])
    const resumed=advanceOnboardingText(session,'resume','RESUME')
    expect(resumed.reply).toContain('practice/business name');expect(resumed.session.providerDraft).toEqual({categorySlug:'clinics'})
    expect(resumed.session.state).toBe(session.state)
  })
  it('requires explicit consent and keeps invalid replies in the current state',()=>{
    const {session}=walk(['Hi','Name','English','SEEKER'])
    expect(advanceOnboardingText(session,'no-consent','maybe').session.state).toBe('CONSENT')
    expect(advanceOnboardingText(session,'decline','DECLINE').session.state).toBe('DECLINED')
  })
  it('opts out and requires an explicit restart before collecting any more details',()=>{
    const stopped=advanceOnboardingText(start(),'stop','STOP').session
    const ignored=advanceOnboardingText(stopped,'later','my name')
    expect(ignored.outbox.template).toBe('no_send');expect(ignored.session.state).toBe('OPTED_OUT')
    const restarted=advanceOnboardingText(ignored.session,'restart','START').session
    expect(restarted.state).toBe('NAME');expect(restarted.consent).toBeUndefined()
  })
  it('revalidates answers after correction rather than preserving stale provider intent',()=>{
    const {session}=walk(['Hi','Name','English','PROVIDER','AGREE','3','Practice','SAME'])
    const corrected=advanceOnboardingText(session,'edit','EDIT ROLE').session
    expect(corrected.state).toBe('ROLE');expect(corrected.providerDetails).toBeUndefined();expect(corrected.consent).toBeUndefined()
  })
  it('corrects a name without making the provider repeat the practice setup',()=>{
    const {session}=walk(['Hi','Name','English','PROVIDER','AGREE','3','Practice','SAME'])
    const editing=advanceOnboardingText(session,'edit-name','EDIT NAME').session
    const corrected=advanceOnboardingText(editing,'new-name','Correct Name').session
    expect(corrected.state).toBe('REVIEW');expect(corrected.name).toBe('Correct Name');expect(corrected.providerDetails).toEqual(session.providerDetails)
  })
  it('does not persist unstructured medical details as seeker onboarding preferences',()=>{
    const {session}=walk(['Hi','Name','English','SEEKER','AGREE'])
    const result=advanceOnboardingText(session,'details','I have diabetes and my readings are private')
    expect(result.session.roleDetails).toBeUndefined();expect(result.session.state).toBe('ROLE_DETAILS')
  })
  it('marks an unsupported activation category as early access without inventing access',()=>{
    const {session}=walk(['Hi','Name','English','PROVIDER','AGREE','7','Example','SAME','CONFIRM'])
    expect(session.providerDetails?.providerType).toBeNull();expect(session.state).toBe('ONBOARDING_RECORDED')
  })
  it('does not reprocess an inbound message after session persistence/reload',()=>{
    const result=advanceOnboardingText(start(),'unique','Hi')
    const saved=JSON.parse(JSON.stringify(result.session))
    expect(advanceOnboardingText(saved,'unique','Hi').session).toEqual(saved)
  })
})
