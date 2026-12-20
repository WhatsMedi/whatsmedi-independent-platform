'use client';

import { useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  ClipboardList,
  HeartPulse,
  MessageCircle,
  ShieldCheck,
  Stethoscope,
  Users,
} from 'lucide-react';
import { WHATSMEDI_BRAND_ASSETS } from '@/whatsmedi/website/brand-assets';
import { buildWhatsAppHandoff } from '@/whatsmedi/messaging/whatsapp-handoff';
import { PROVIDER_ONBOARDING_CATEGORIES } from '@/whatsmedi/provider-experience/provider-type-registry';

type Audience = 'me' | 'family' | 'provider';
type Language = 'en' | 'hi';

const NEEDS = [
  { id: 'ask', en: 'Ask a health question', hi: 'सेहत के बारे में पूछें' },
  { id: 'symptom', en: 'Understand a symptom', hi: 'लक्षण समझें' },
  { id: 'report', en: 'Understand a medical report', hi: 'मेडिकल रिपोर्ट समझें' },
  { id: 'check', en: 'Explore a health check', hi: 'हेल्थ चेक समझें' },
  { id: 'habits', en: 'Build healthier habits', hi: 'अच्छी आदतें बनाएं' },
  { id: 'family', en: 'Manage family healthcare', hi: 'परिवार की सेहत संभालें' },
  { id: 'care', en: 'Find and navigate care', hi: 'सही हेल्थकेयर खोजें' },
  { id: 'followup', en: 'Follow up and reminders', hi: 'फॉलो-अप व रिमाइंडर' },
] as const;

const AUDIENCES = [
  { id: 'me', en: 'For me', hi: 'मेरे लिए', subEn: 'My own health', subHi: 'मेरी सेहत', Icon: HeartPulse },
  { id: 'family', en: 'For my family', hi: 'मेरे परिवार के लिए', subEn: 'Parents, children and loved ones', subHi: 'माता-पिता, बच्चे और अपने लोग', Icon: Users },
  { id: 'provider', en: 'I provide healthcare', hi: 'मैं हेल्थ प्रोवाइडर हूँ', subEn: 'Doctors, pharmacies, labs and more', subHi: 'डॉक्टर, फार्मेसी, लैब व अन्य', Icon: Stethoscope },
] as const;

const PROVIDER_GOALS = [
  { id: 'identity', en: 'Create my digital presence', hi: 'मेरी डिजिटल पहचान बनाएं' },
  { id: 'patients', en: 'Connect with my patients', hi: 'मरीजों से जुड़ें' },
  { id: 'operations', en: 'Explore digital workflows', hi: 'डिजिटल कामकाज समझें' },
] as const;

const tr = (language: Language, en: string, hi: string) => language === 'hi' ? hi : en;

export default function StartPage() {
  const [language, setLanguage] = useState<Language>('en');
  const [step, setStep] = useState<1 | 2>(1);
  const [audience, setAudience] = useState<Audience>('me');
  const [need, setNeed] = useState<string>('ask');
  const [providerKind, setProviderKind] = useState<string>('pharmacies');
  const [providerGoal, setProviderGoal] = useState<string>('identity');

  const webPaths: Record<string, string> = {
    ask: '/whatsmedi-ai?view=Today', symptom: '/seekers/understand-symptom',
    report: '/whatsmedi-ai?view=My%20Health', check: '/seekers/health-check',
    habits: '/seekers/healthier-habits', family: '/seekers/family-health',
    care: '/whatsmedi-ai?view=My%20Care', followup: '/whatsmedi-ai?view=Next',
  };
  const selectedNeed = NEEDS.find(item => item.id === need) ?? NEEDS[0];
  const category = PROVIDER_ONBOARDING_CATEGORIES.find(item => item.slug === providerKind)
    ?? PROVIDER_ONBOARDING_CATEGORIES[0];

  const webPath = audience === 'provider'
    ? category.providerType
      ? '/signup?role=provider&next=%2Fprovider&source=public&providerType=' + encodeURIComponent(category.providerType)
      : '/providers'
    : audience === 'family' ? '/seekers/family-health' : webPaths[selectedNeed.id];

  // Only fixed, non-clinical selections appear in this link. No symptoms,
  // personal records, uploaded files or other sensitive details are included.
  // This opens WhatsApp and does not enroll a person or activate a provider.
  const whatsappLink = useMemo(() => {
    if (audience === 'provider') {
      return buildWhatsAppHandoff(
        'provider',
        `Hello WhatsMedi, I would like to start ${category.label} provider onboarding. Please share the approved one-question-at-a-time WhatsApp path.`,
      );
    }
    return buildWhatsAppHandoff(
      'seeker',
      `Hello WhatsMedi. I would like to join Early Access ${audience === 'family' ? 'for family healthcare' : 'for myself'}. My starting interest is: ${selectedNeed.en}. Please guide me one question at a time.`,
    );
  }, [audience, category.label, selectedNeed.en]);

  return (
    <main className="min-h-screen bg-[#f4faf8] text-slate-900">
      <div className="mx-auto min-h-screen max-w-6xl px-4 pb-8 pt-4 sm:px-8">
        <header className="flex items-center justify-between gap-3">
          <Link href="/" aria-label="WhatsMedi home" className="inline-flex max-w-[170px] items-center rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700">
            <Image src={WHATSMEDI_BRAND_ASSETS.websiteLight} alt="WhatsMedi" width={310} height={78} priority className="h-auto w-[150px] object-contain sm:w-[170px]" />
          </Link>
          <div className="flex items-center gap-2">
            <div className="flex rounded-full border border-teal-100 bg-white p-1 text-xs font-semibold" aria-label="Choose language">
              <button type="button" onClick={() => setLanguage('en')} aria-pressed={language === 'en'} className={`rounded-full px-3 py-2 ${language === 'en' ? 'bg-teal-700 text-white' : 'text-slate-700'}`}>English</button>
              <button type="button" onClick={() => setLanguage('hi')} aria-pressed={language === 'hi'} className={`rounded-full px-3 py-2 ${language === 'hi' ? 'bg-teal-700 text-white' : 'text-slate-700'}`}>हिंदी</button>
            </div>
            <a href={buildWhatsAppHandoff('general', 'Hi')} target="_blank" rel="noopener noreferrer" className="hidden rounded-full px-3 py-2 text-sm font-semibold text-teal-800 underline underline-offset-4 sm:inline-block">
              {tr(language, 'Skip setup', 'सेटअप छोड़ें')}
            </a>
          </div>
        </header>

        <div className="grid gap-7 pt-8 md:grid-cols-[0.84fr_1.16fr] md:gap-10 md:pt-14">
          <section className="max-w-lg pt-1">
            <p className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-2 text-xs font-bold tracking-wide text-teal-800 shadow-sm">
              <MessageCircle size={15} aria-hidden="true" /> Healthcare on WhatsApp
            </p>
            <h1 className="mt-5 text-[clamp(2.1rem,5vw,3.5rem)] font-bold leading-[1.12] tracking-tight">
              {tr(language, 'WhatsMedi se pooch lo.', 'WhatsMedi से पूछ लो।')}
            </h1>
            <p className="mt-4 text-lg leading-7 text-slate-600">
              {tr(language, 'Ask WhatsMedi. Your personal health & healthcare companion.', 'Ask WhatsMedi. आपकी सेहत और हेल्थकेयर का साथी।')}
            </p>
            <div className="mt-7 space-y-4 text-sm text-slate-700">
              <p className="flex items-start gap-3"><MessageCircle size={18} className="mt-0.5 shrink-0 text-teal-700" aria-hidden="true" /><span>{tr(language, 'Start on the WhatsApp you already use. No new app needed.', 'अपने WhatsApp से शुरू करें। नया ऐप नहीं चाहिए।')}</span></p>
              <p className="flex items-start gap-3"><Users size={18} className="mt-0.5 shrink-0 text-teal-700" aria-hidden="true" /><span>{tr(language, 'One entry for individuals, families and healthcare providers.', 'एक ही जगह: व्यक्ति, परिवार और हेल्थ प्रोवाइडर।')}</span></p>
              <p className="flex items-start gap-3"><ShieldCheck size={18} className="mt-0.5 shrink-0 text-teal-700" aria-hidden="true" /><span>{tr(language, 'Saving or sharing health information requires separate permission.', 'हेल्थ डेटा सेव या शेयर करने से पहले अलग अनुमति ज़रूरी है।')}</span></p>
            </div>
          </section>

          <section className="overflow-hidden rounded-[28px] border border-teal-100 bg-white shadow-[0_16px_60px_-30px_rgba(7,91,77,0.35)]" aria-label="WhatsMedi quick start">
            <div className="border-b border-slate-100 px-5 pb-5 pt-6 sm:px-8">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-bold uppercase tracking-[0.15em] text-teal-800">
                  {tr(language, `Step ${step} of 2`, `चरण ${step} / 2`)}
                </span>
                <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
                  {tr(language, 'Quick start · Early Access', 'क्विक स्टार्ट · अर्ली एक्सेस')}
                </span>
              </div>
              <div className="mt-4 flex gap-2" aria-hidden="true">
                <span className="h-1.5 flex-1 rounded-full bg-teal-700" />
                <span className={`h-1.5 flex-1 rounded-full ${step === 2 ? 'bg-teal-700' : 'bg-slate-100'}`} />
              </div>
              <h2 className="mt-6 text-2xl font-bold tracking-tight sm:text-[28px]">
                {step === 1
                  ? tr(language, 'Who can we help?', 'हम किसकी मदद करें?')
                  : audience === 'provider'
                    ? tr(language, 'What healthcare service do you provide?', 'आप कौन-सी हेल्थकेयर सेवा देते हैं?')
                    : tr(language, 'What would you like to do first?', 'आप सबसे पहले क्या करना चाहेंगे?')}
              </h2>
              <p className="mt-2 text-sm leading-6 text-slate-500">
                {step === 1
                  ? tr(language, 'Just one choice. We will guide you from there.', 'बस एक विकल्प चुनें। आगे हम मदद करेंगे।')
                  : audience === 'provider'
                    ? tr(language, 'Choose your category. Verification is required before provider access.', 'अपनी श्रेणी चुनें। प्रोवाइडर एक्सेस से पहले सत्यापन ज़रूरी है।')
                    : tr(language, 'Choose a starting interest. You can change it later.', 'शुरुआत के लिए एक विषय चुनें। बाद में बदल सकते हैं।')}
              </p>
            </div>

            <div className="px-5 py-6 sm:px-8">
              {step === 1 ? (
                <div className="space-y-3">
                  {AUDIENCES.map(item => {
                    const Icon = item.Icon;
                    const selected = audience === item.id;
                    return (
                      <button key={item.id} type="button" aria-pressed={selected} onClick={() => setAudience(item.id)}
                        className={`flex min-h-[88px] w-full items-center gap-4 rounded-2xl border p-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 ${selected ? 'border-teal-600 bg-teal-50 ring-1 ring-teal-600' : 'border-slate-200 bg-white hover:border-teal-300'}`}>
                        <span className="flex size-13 shrink-0 items-center justify-center rounded-2xl bg-teal-100 text-teal-700"><Icon size={26} aria-hidden="true" /></span>
                        <span className="min-w-0 flex-1">
                          <strong className="block text-base">{tr(language, item.en, item.hi)}</strong>
                          <span className="mt-1 block text-sm text-slate-500">{tr(language, item.subEn, item.subHi)}</span>
                        </span>
                        <span aria-hidden="true" className={`flex size-6 shrink-0 items-center justify-center rounded-full border-2 ${selected ? 'border-teal-700 bg-teal-700 text-white' : 'border-slate-300'}`}>{selected ? '✓' : ''}</span>
                      </button>
                    );
                  })}
                </div>
              ) : audience === 'provider' ? (
                <div className="space-y-5">
                  <div>
                    <label htmlFor="provider-category" className="mb-2 block text-sm font-semibold">{tr(language, 'Provider category', 'हेल्थ प्रोवाइडर की श्रेणी')}</label>
                    <select id="provider-category" value={providerKind} onChange={event => setProviderKind(event.target.value)} className="min-h-13 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base focus-visible:outline-2 focus-visible:outline-teal-700">
                      {PROVIDER_ONBOARDING_CATEGORIES.map(item => <option key={item.slug} value={item.slug}>{item.label}</option>)}
                    </select>
                  </div>
                  <fieldset>
                    <legend className="mb-2 text-sm font-semibold">{tr(language, 'What is your first goal?', 'आपका पहला लक्ष्य क्या है?')}</legend>
                    <div className="space-y-2">
                      {PROVIDER_GOALS.map(item => <button key={item.id} type="button" aria-pressed={providerGoal === item.id} onClick={() => setProviderGoal(item.id)} className={`min-h-12 w-full rounded-xl border px-4 py-3 text-left text-sm font-medium ${providerGoal === item.id ? 'border-teal-700 bg-teal-50 text-teal-900' : 'border-slate-200 text-slate-700'}`}>{tr(language, item.en, item.hi)}</button>)}
                    </div>
                  </fieldset>
                  <p className="rounded-xl bg-amber-50 p-3 text-xs leading-5 text-amber-900">
                    {tr(language, 'Choosing a category does not verify a licence, open an account or enable restricted services.', 'श्रेणी चुनने से लाइसेंस सत्यापन, अकाउंट एक्टिवेशन या प्रतिबंधित सेवाओं की अनुमति नहीं मिलती।')}
                  </p>
                </div>
              ) : (
                <fieldset>
                  <legend className="sr-only">{tr(language, 'Choose your first need', 'अपनी पहली ज़रूरत चुनें')}</legend>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {NEEDS.map((item, index) => <button key={item.id} type="button" aria-pressed={need === item.id} onClick={() => setNeed(item.id)}
                      className={`flex min-h-18 items-center gap-3 rounded-xl border px-4 py-3 text-left text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 ${need === item.id ? 'border-teal-700 bg-teal-50 text-teal-950' : 'border-slate-200 bg-white text-slate-800 hover:border-teal-300'}`}>
                      <span className={`flex size-8 shrink-0 items-center justify-center rounded-lg text-xs ${need === item.id ? 'bg-teal-700 text-white' : 'bg-slate-100 text-teal-700'}`}>{index + 1}</span>
                      <span>{tr(language, item.en, item.hi)}</span>
                    </button>)}
                  </div>
                </fieldset>
              )}
            </div>

            <div className="border-t border-slate-100 px-5 py-5 sm:px-8">
              {step === 1 ? (
                <button type="button" onClick={() => setStep(2)} className="flex min-h-13 w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-5 py-3 font-semibold text-white hover:bg-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700">
                  {tr(language, 'Continue', 'आगे बढ़ें')} <ArrowRight size={19} aria-hidden="true" />
                </button>
              ) : (
                <div className="space-y-3">
                  <Link href={webPath} className="flex min-h-14 w-full items-center justify-center gap-3 rounded-xl bg-slate-950 px-4 py-3 font-semibold text-white">
                    {tr(language, 'Continue on the website', 'वेबसाइट पर आगे बढ़ें')} <ArrowRight size={19} aria-hidden="true" />
                  </Link>
                  <a href={whatsappLink} target="_blank" rel="noopener noreferrer" className="flex min-h-14 w-full items-center justify-center gap-2 rounded-xl bg-[#087f62] px-4 py-3 text-center font-semibold text-white hover:bg-[#066b53] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700">
                    <MessageCircle size={20} aria-hidden="true" /> {tr(language, 'Continue on WhatsApp', 'WhatsApp पर आगे बढ़ें')} <ArrowRight size={19} aria-hidden="true" />
                  </a>
                  <button type="button" onClick={() => setStep(1)} className="inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-medium text-slate-600 underline underline-offset-4"><ArrowLeft size={17} aria-hidden="true" />{tr(language, 'Change my choice', 'अपना विकल्प बदलें')}</button>
                  <p className="text-xs leading-5 text-slate-500">
                    {audience === 'provider'
                      ? tr(language, `WhatsApp will open with a request to start ${category.label.toLowerCase()} onboarding. Your other goal selection stays on this page.`, 'WhatsApp आपकी चुनी हुई श्रेणी का ऑनबोर्डिंग अनुरोध खोलेगा। दूसरा लक्ष्य केवल इसी पेज पर रहेगा।')
                      : tr(language, 'WhatsApp will open with a short message containing only your chosen category and interest, not your private health details.', 'WhatsApp में केवल आपका चुना हुआ विषय और रुचि जाएगा, कोई निजी मेडिकल जानकारी नहीं।')}
                  </p>
                </div>
              )}
              <a href={buildWhatsAppHandoff('general', 'Hi')} target="_blank" rel="noopener noreferrer" className="mt-4 block text-center text-sm font-semibold text-teal-800 underline underline-offset-4 sm:hidden">
                {tr(language, 'Skip setup · Ask WhatsMedi', 'सेटअप छोड़ें · WhatsMedi से पूछें')}
              </a>
            </div>
          </section>
        </div>

        <section className="mx-auto mt-8 max-w-4xl rounded-2xl border border-slate-200 bg-white px-5 py-4 text-xs leading-5 text-slate-600">
          <div className="flex items-start gap-3">
            <ClipboardList size={20} className="mt-0.5 shrink-0 text-teal-800" aria-hidden="true" />
            <p><strong className="text-slate-900">{tr(language, 'What this quick start does:', 'यह क्विक स्टार्ट क्या करता है:')}</strong> {tr(language, 'Continue on the website or open a WhatsApp draft that you choose whether to send. It does not create a medical record, diagnose, book an appointment, or activate a provider service. Availability is confirmed separately.', 'यह रास्ता चुनने में मदद करता है और WhatsApp पर भेजने के लिए एक ड्राफ्ट खोलता है। यह मेडिकल रिकॉर्ड नहीं बनाता, निदान या बुकिंग नहीं करता, और प्रोवाइडर सेवा चालू नहीं करता। उपलब्धता अलग से पुष्टि की जाती है।')}</p>
          </div>
          <p className="mt-3 border-t border-slate-100 pt-3">{tr(language, 'For a medical emergency in India, call 112 or seek urgent in-person care. Do not rely on a chat response.', 'भारत में मेडिकल इमरजेंसी के लिए 112 पर कॉल करें या तुरंत इलाज लें। चैट के जवाब का इंतज़ार न करें।')}</p>
          <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm">
            <Link href={audience === 'provider' ? '/providers' : '/seekers'} className="font-semibold text-teal-800 underline underline-offset-4">{tr(language, 'Explore the experience', 'सेवाएं देखें')}</Link>
            <Link href="/trust" className="font-semibold text-teal-800 underline underline-offset-4">{tr(language, 'Trust and privacy', 'भरोसा और प्राइवेसी')}</Link>
          </div>
        </section>
      </div>
    </main>
  );
}
