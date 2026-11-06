import type { FlowTemplate, FlowTemplateNode } from './templates';
import { PROVIDER_TYPES, PROVIDER_TYPE_REGISTRY, type ProviderType } from '../../whatsmedi/provider-experience/provider-type-registry';

/** Conversation configuration for the existing WhatsMedi runner. No activation authority. */
const SERVICE_SETUP: Record<ProviderType, { title: string; service: string; availability: string; operation: string }> = {
  DOCTOR: { title: 'Doctor / specialist', service: 'What is your specialty and which consultations do you offer?', availability: 'What are your consultation hours and appointment duration?', operation: 'Appointments, queue support and follow-up requests' },
  CLINIC: { title: 'Clinic', service: 'Which specialties and services does your clinic provide?', availability: 'What are your opening hours and appointment or walk-in arrangements?', operation: 'Reception, appointments and queue support' },
  HOSPITAL: { title: 'Hospital', service: 'Which departments and patient coordination services should we set up first?', availability: 'What are your OPD hours and department contact arrangements?', operation: 'OPD, department coordination and referral requests' },
  PHARMACY: { title: 'Pharmacy', service: 'Do you offer collection, local delivery or both? Do not send prescriptions here.', availability: 'What are your opening hours and delivery areas?', operation: 'Secure prescription intake support and fulfilment enquiries; pharmacist approval remains required' },
  DIAGNOSTIC_LAB: { title: 'Diagnostic laboratory', service: 'Which test services and home sample collection options do you offer?', availability: 'What are your collection hours, service areas and report turnaround estimates?', operation: 'Test bookings, sample collection and report-access support' },
  IMAGING_CENTRE: { title: 'Imaging centre', service: 'Which imaging modalities do you offer? Do not send patient reports here.', availability: 'What are your scan appointment hours and preparation review arrangements?', operation: 'Scan bookings, preparation and secure report-access support' },
  OPTICAL_PRACTICE: { title: 'Optical practice', service: 'Which optical examination and eyewear-coordination services do you offer?', availability: 'What are your verified service areas and appointment windows?', operation: 'Optical coordination only; diagnosis, prescriptions, payments and fulfilment remain disabled' },
  OPTOMETRIST: { title: 'Optometrist', service: 'Which optometry consultation-coordination services do you offer?', availability: 'What are your consultation hours and appointment windows?', operation: 'Optometry coordination only; diagnosis, prescriptions, payments and fulfilment remain disabled' },
  DENTIST: { title: 'Dentist', service: 'Which dental services and specialties do you provide?', availability: 'What are your appointment hours and typical visit duration?', operation: 'Dental appointments and clinician-directed follow-ups' },
  PHYSIOTHERAPIST: { title: 'Physiotherapist', service: 'Which physiotherapy services do you offer, and are visits at clinic or home?', availability: 'What are your session hours, duration and home-visit areas?', operation: 'Sessions, visit coordination and therapist-directed follow-ups' },
  HOMECARE_AGENCY: { title: 'Homecare agency', service: 'Which homecare services and staff categories do you provide?', availability: 'Which areas, visit hours and shift arrangements can you support?', operation: 'Homecare requests, staffing and visit coordination' },
  NURSING_PROVIDER: { title: 'Nursing provider', service: 'Which nursing services are within your registered scope of practice?', availability: 'Which areas, visit hours and shifts can you support?', operation: 'Nursing visits and shift coordination with scope checks' },
  MENTAL_HEALTH_PROFESSIONAL: { title: 'Mental health', service: 'What is your professional role and consultation scope? Do not share patient details.', availability: 'What are your consultation hours and privacy arrangements?', operation: 'Private appointment coordination; clinical information stays in secure workflows' },
  SPECIALTY_CARE: { title: 'Specialty care', service: 'Which named specialty consultation-coordination services do you provide?', availability: 'What are your consultation hours and appointment windows?', operation: 'Named-specialty coordination only; no unrestricted clinical authority, diagnosis, prescriptions, payments or fulfilment' },
  AMBULANCE_SERVICE: { title: 'Ambulance service', service: 'Which vehicle and crew types do you operate?', availability: 'Which service areas and staffed hours do you cover?', operation: 'Availability enquiries and transport coordination; no dispatch is confirmed by this menu' },
  HOMECARE: { title: 'Homecare', service: 'Which homecare services and staff categories do you provide?', availability: 'Which areas, visit hours and shift arrangements can you support?', operation: 'Homecare requests, staffing and visit coordination' },
  WELLNESS: { title: 'Wellness', service: 'Which wellbeing services do you provide within your approved scope?', availability: 'Which locations, hours and appointment formats can you support?', operation: 'Wellness enquiries and authorised follow-up coordination' },
};

const node = (node_key: string, node_type: FlowTemplateNode['node_type'], config: FlowTemplateNode['config']): FlowTemplateNode => ({ node_key, node_type, config });
const message = (key: string, text: string, next: string) => node(key, 'send_message', { text, next_node_key: next });
const collect = (key: string, prompt_text: string, var_key: string, next: string) => node(key, 'collect_input', { prompt_text, var_key, next_node_key: next });
const buttons = (key: string, text: string, choices: [string, string, string][]) => node(key, 'send_buttons', { text, buttons: choices.map(([reply_id, title, next_node_key]) => ({ reply_id, title, next_node_key })) });

export function buildWhatsMediProviderTemplate(): FlowTemplate {
  const nodes: FlowTemplateNode[] = [
    node('start', 'start', { next_node_key: 'purpose' }),
    buttons('purpose', 'Welcome to WhatsMedi ProviderVerse. Healthcare on WhatsApp. How can we help? / Kaise madad karein?', [
      ['wm_join', 'Set up my service', 'consent'], ['wm_desk', 'Provider support', 'desk'], ['wm_human', 'Talk to team', 'human'],
    ]),
    buttons('consent', 'May WhatsMedi use your business setup answers to contact you and prepare your provider application? This does not activate your service or enrol you in marketing. Share business information only. / Kya aap sahmat hain?', [
      ['wm_consent_yes', 'I agree / Sahmat', 'category_one'], ['wm_consent_no', 'Not now / Abhi nahi', 'declined'], ['wm_consent_help', 'Ask the team', 'human'],
    ]),
    message('declined', 'No setup answers have been requested. You can return with JOIN PROVIDER. Your chat remains subject to the existing messaging retention policy.', 'end'),
    node('human', 'handoff', { note: 'WhatsMedi provider support requested. Check account and sender identity before disclosing provider information. No automatic service approval.' }),
    node('end', 'end', {}),
    node('desk', 'send_list', { text: 'What do you need help with? The team will check your identity and service permissions before accessing records or taking action. No action is completed by selecting a topic.', button_label: 'Provider support', sections: [{ rows: [
      { reply_id: 'wm_status', title: 'Verification status', next_node_key: 'desk_status' },
      { reply_id: 'wm_today', title: 'Today / appointments', next_node_key: 'desk_today' },
      { reply_id: 'wm_availability', title: 'Change availability', next_node_key: 'desk_availability' },
      { reply_id: 'wm_requests', title: 'Service requests', next_node_key: 'desk_requests' },
      { reply_id: 'wm_followup', title: 'Follow-up support', next_node_key: 'desk_followup' },
      { reply_id: 'wm_pause', title: 'Pause / resume', next_node_key: 'desk_pause' },
      { reply_id: 'wm_privacy', title: 'Privacy / stop contact', next_node_key: 'desk_privacy' },
    ] }] }),
  ];
  for (const topic of ['status', 'today', 'availability', 'requests', 'followup', 'pause', 'privacy']) {
    nodes.push(node(`desk_${topic}`, 'handoff', { note: `Provider request: ${topic}. Verify sender-to-provider membership and minimum role. Read current status from the governed backend. Confirm requested changes before execution. For privacy requests, honour the existing consent/retention process. Never approve credentials, prescriptions or dispatch from a flow answer.` }));
  }
  // Meta list messages allow ten rows in total. Use two pages for twelve categories.
  for (const [page, types] of [PROVIDER_TYPES.slice(0, 8), PROVIDER_TYPES.slice(8)].entries()) {
    const rows = types.map(type => ({ reply_id: `wm_type_${type}`, title: SERVICE_SETUP[type].title, next_node_key: `${type}_name` }));
    rows.push({ reply_id: page === 0 ? 'wm_more' : 'wm_back', title: page === 0 ? 'More provider types' : 'Previous categories', next_node_key: page === 0 ? 'category_two' : 'category_one' });
    nodes.push(node(page === 0 ? 'category_one' : 'category_two', 'send_list', { text: 'What type of healthcare service do you provide? / Aapki service ka prakar?', button_label: 'Choose provider type', sections: [{ title: 'Healthcare providers', rows }] }));
  }
  for (const type of PROVIDER_TYPES) {
    const pack = SERVICE_SETUP[type];
    const key = (suffix: string) => `${type}_${suffix}`;
    const registry = PROVIDER_TYPE_REGISTRY[type];
    nodes.push(
      collect(key('name'), `${pack.title}: what is your professional or business name?`, 'provider_name', key('contact')),
      collect(key('contact'), 'Who is the authorised contact? Enter their name and business email. We will verify authority separately.', 'provider_contact', key('location')),
      collect(key('location'), 'What is your business address and city or service area?', 'provider_location', key('service')),
      collect(key('service'), pack.service, 'provider_service', key('availability')),
      collect(key('availability'), pack.availability, 'provider_availability', key('review')),
      buttons(key('review'), `${pack.title} setup summary\nName: {{vars.provider_name}}\nContact: {{vars.provider_contact}}\nLocation: {{vars.provider_location}}\nServices: {{vars.provider_service}}\nAvailability: {{vars.provider_availability}}\nPlease confirm these business details. Credentials have not been verified.`, [
        [`wm_confirm_${type}`, 'Confirm details', key('next')], [`wm_edit_${type}`, 'Edit answers', key('name')], [`wm_cancel_${type}`, 'Cancel setup', 'end'],
      ]),
      message(key('next'), `Your setup answers are ready for the WhatsMedi team. Next: authorised account access, private credential upload and independent verification. Required evidence: ${registry.credentials.join(', ').replaceAll('_', ' ')}. The team will provide the secure authenticated setup path. Do not send credential documents, patient records or prescriptions into this setup chat. Your service is not active yet.`, key('handoff')),
      node(key('handoff'), 'handoff', { note: `Provider application intake confirmed; providerType=${type}. Setup consent was given in the consent node, and details confirmed at ${key('review')}. Answers remain in this tenant-scoped flow run. Reconfirm identity/authority, provision through existing Provider Activation Engine, collect documents in its private bucket, arrange independent credential review, run a category-specific service rehearsal, then confirm activation from backend status. First-value workflow: ${pack.operation}. No clinical approval, payment, live booking or dispatch has been performed.` }),
    );
  }
  return { slug: 'whatsmedi_providerverse', name: 'WhatsMedi ProviderVerse', description: 'One WhatsApp setup conversation for the approved provider categories: consent, tailored questions, review and accountable team handoff. Includes provider support routing. Activation and service execution require the existing governed backend.', icon: 'UserPlus', trigger_type: 'keyword', trigger_config: { keywords: ['join provider', 'provider setup', 'provider support'], match_type: 'exact', case_sensitive: false }, entry_node_id: 'start', nodes };
}
