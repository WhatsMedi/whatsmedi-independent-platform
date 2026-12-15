import { describe, expect, it } from 'vitest'
import { createOnboardingSession, normalizeWhatsAppSender } from './onboarding-state'
import { advanceOnboardingText } from './onboarding-text'
const start=()=>createOnboardingSession('tenant',normalizeWhatsAppSender('sender-001'),'session')
function walk(texts:string[]) { let session=start();let last; for(const [i,text] of texts.entries()){last=advanceOnboardingText(session,`message-${i}`,text);session=last.session} return {session,last:last!} }
describe('ordinary WhatsApp onboarding replies',()=>{
  it('records seeker preferences without requesting a medical history or granting health access',()=>{
    const {session,last}=walk(['Hi','English','SEEKER','Seeker Name','AGREE','FIND CARE','CONFIRM'])
    expect(session.state).toBe('ONBOARDING_RECORDED');expect(session.roleDetails).toEqual({intent:'FIND CARE'})
    expect(last.reply).toContain('Verified identity linking');expect(last.reply).not.toContain('workspace is ready')
  })
  it('collects provider category, organisation and Digital Space through separate chat turns',()=>{
    const {session,last}=walk(['Hi','English','PROVIDER','Provider Name','AGREE','3','Example Clinic','SAME','CONFIRM'])
    expect(session.providerDetails).toEqual({categorySlug:'clinics',providerType:'CLINIC',organisationName:'Example Clinic',workspaceName:'Example Clinic'})
    expect(session.state).toBe('ONBOARDING_RECORDED');expect(last.reply).toContain('independent review')
  })
  it('resumes the exact outstanding question without advancing or losing previous answers',()=>{
    const {session}=walk(['Hi','English','PROVIDER','Provider Name','AGREE','3'])
    const resumed=advanceOnboardingText(session,'resume','RESUME')
    expect(resumed.reply).toContain('practice/business name');expect(resumed.session.providerDraft).toEqual({categorySlug:'clinics'})
    expect(resumed.session.state).toBe(session.state)
  })
  it('requires explicit consent and keeps invalid replies in the current state',()=>{
    const {session}=walk(['Hi','English','SEEKER','Name'])
    expect(advanceOnboardingText(session,'no-consent','maybe').session.state).toBe('CONSENT')
    expect(advanceOnboardingText(session,'decline','DECLINE').session.state).toBe('DECLINED')
  })
  it('opts out and requires an explicit restart before collecting any more details',()=>{
    const stopped=advanceOnboardingText(start(),'stop','STOP').session
    const ignored=advanceOnboardingText(stopped,'later','my name')
    expect(ignored.outbox.template).toBe('no_send');expect(ignored.session.state).toBe('OPTED_OUT')
    const restarted=advanceOnboardingText(ignored.session,'restart','START').session
    expect(restarted.state).toBe('LANGUAGE');expect(restarted.consent).toBeUndefined()
  })
  it('revalidates answers after correction rather than preserving stale provider intent',()=>{
    const {session}=walk(['Hi','English','PROVIDER','Name','AGREE','3','Practice','SAME'])
    const corrected=advanceOnboardingText(session,'edit','EDIT ROLE').session
    expect(corrected.state).toBe('ROLE');expect(corrected.providerDetails).toBeUndefined();expect(corrected.consent).toBeUndefined()
  })
  it('corrects a name without making the provider repeat the practice setup',()=>{
    const {session}=walk(['Hi','English','PROVIDER','Name','AGREE','3','Practice','SAME'])
    const editing=advanceOnboardingText(session,'edit-name','EDIT NAME').session
    const corrected=advanceOnboardingText(editing,'new-name','Correct Name').session
    expect(corrected.state).toBe('REVIEW');expect(corrected.name).toBe('Correct Name');expect(corrected.providerDetails).toEqual(session.providerDetails)
  })
  it('does not persist unstructured medical details as seeker onboarding preferences',()=>{
    const {session}=walk(['Hi','English','SEEKER','Name','AGREE'])
    const result=advanceOnboardingText(session,'details','I have diabetes and my readings are private')
    expect(result.session.roleDetails).toBeUndefined();expect(result.session.state).toBe('ROLE_DETAILS')
  })
  it('marks an unsupported activation category as early access without inventing access',()=>{
    const {session}=walk(['Hi','English','PROVIDER','Name','AGREE','7','Example','SAME','CONFIRM'])
    expect(session.providerDetails?.providerType).toBeNull();expect(session.state).toBe('ONBOARDING_RECORDED')
  })
  it('does not reprocess an inbound message after session persistence/reload',()=>{
    const result=advanceOnboardingText(start(),'unique','Hi')
    const saved=JSON.parse(JSON.stringify(result.session))
    expect(advanceOnboardingText(saved,'unique','Hi').session).toEqual(saved)
  })
})


describe('language policy',()=>{
 it('asks for language before collecting a name',()=>{
  const r=advanceOnboardingText(start(),'first','Hi');expect(r.session.state).toBe('LANGUAGE');expect(r.session.name).toBeUndefined()
 })
 it('completes a Hindi seeker journey with Hindi prompts',()=>{
  const {session,last}=walk(['Hi','हिंदी','स्वास्थ्य सहायता','नाम','सहमत','देखभाल खोजें','पुष्टि करें'])
  expect(session.state).toBe('ONBOARDING_RECORDED');expect(session.language).toBe('Hindi');expect(last.reply).toContain('आपकी पसंद')
 })
 it('forces provider workflows to English even after a Hindi choice',()=>{
  const {session}=walk(['Hi','Hindi','PROVIDER','Name','AGREE','8','Practice','SAME','CONFIRM'])
  expect(session.language).toBe('English');expect(session.providerDetails?.providerType).toBe('PHARMACY')
  const edit=advanceOnboardingText(session,'edit-language','EDIT LANGUAGE')
  expect(advanceOnboardingText(edit.session,'hindi','Hindi').session.language).toBe('English')
 })
})
