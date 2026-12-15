/**
 * SSRS-01 v1.0 §§2-4: informational seeker service taxonomy.
 * Describes target services; this is NOT the service availability or entitlement authority.
 * Live availability and T0-T3 are always derived from server-side governed contracts.
 */
export type SeekerNavHead = 'Ask' | 'Today' | 'Next' | 'My Health' | 'My Care' | 'Family';
export type SeekerPublicServiceHead = Readonly<{
  id: `SVC-${string}`;
  title: string;
  summary: string;
  lead: SeekerNavHead;
}>;
export const SEEKER_NAV_HEADS: readonly SeekerNavHead[] = ['Ask', 'Today', 'Next', 'My Health', 'My Care', 'Family'];
export const SEEKER_SERVICE_HEADS: readonly SeekerPublicServiceHead[] = [
  { id: 'SVC-01', title: 'Health questions & medical understanding', summary: 'Health education, medicines, medical information and visit preparation.', lead: 'Ask' },
  { id: 'SVC-02', title: 'Symptoms & urgency', summary: 'Understand symptoms, warning signs and appropriate next steps.', lead: 'Ask' },
  { id: 'SVC-03', title: 'Daily health & fitness', summary: 'Nutrition, movement, sleep, hydration, stress and healthy routines.', lead: 'Today' },
  { id: 'SVC-04', title: 'Preventive health & longevity', summary: 'Screening guidance, vaccinations, health checks and explainable prevention.', lead: 'My Health' },
  { id: 'SVC-05', title: 'Chronic conditions & BeatNCD', summary: 'Self-management support for diabetes, BP, metabolic and thyroid health.', lead: 'My Health' },
  { id: 'SVC-06', title: 'Diagnostics & medical reports', summary: 'Tests, report understanding, imaging and provider-verified results.', lead: 'My Health' },
  { id: 'SVC-07', title: 'Medicines, prescriptions & pharmacy', summary: 'Medicine education, schedules, pharmacist review and authorised requests.', lead: 'My Care' },
  { id: 'SVC-08', title: 'Doctors, specialists & consultations', summary: 'Provider discovery, visit preparation, enquiries and confirmed appointments where supported.', lead: 'My Care' },
  { id: 'SVC-09', title: 'Hospitals, procedures & treatment navigation', summary: 'Hospital/department information, procedure enquiries and discharge support.', lead: 'My Care' },
  { id: 'SVC-10', title: 'Homecare, nursing & rehabilitation', summary: 'Nursing, physiotherapy, home visits and recovery-care navigation.', lead: 'My Care' },
  { id: 'SVC-11', title: 'Mental health & wellbeing', summary: 'Stress support, mental health education and appropriate professional navigation.', lead: 'Ask' },
  { id: 'SVC-12', title: 'Family & life-stage health', summary: 'Women, children, adolescents, older people, dependants and caregivers.', lead: 'Family' },
  { id: 'SVC-13', title: 'Emergency & urgent access', summary: 'Urgency education and emergency-care navigation; not emergency dispatch.', lead: 'Ask' },
  { id: 'SVC-14', title: 'Personal health records & intelligence', summary: 'Health OS, Vault, Orbit, trends and authorised personal health history.', lead: 'My Health' },
  { id: 'SVC-15', title: 'Insurance, benefits & healthcare payments', summary: 'Coverage information, benefit navigation and source-confirmed payments.', lead: 'My Care' },
  { id: 'SVC-16', title: 'Care coordination, follow-up & proactive assistance', summary: 'Today/Next priorities, consented reminders, care requests and outcomes.', lead: 'Next' },
] as const;

export const SEEKER_DELIVERY_MODES = [
  { id: 'DM-01', title: 'Information & guidance', summary: 'Evidence-aware general information; not independent diagnosis or prescribing.' },
  { id: 'DM-02', title: 'Personal health management', summary: 'Permission-controlled personal health context and self-management.' },
  { id: 'DM-03', title: 'Proactive assistance', summary: 'Optional, frequency-controlled reminders and appropriate follow-up.' },
  { id: 'DM-04', title: 'Healthcare navigation', summary: 'Provider and service discovery based on verified, current sources.' },
  { id: 'DM-05', title: 'Healthcare transactions', summary: 'Real-world actions only when the service, provider and tier are independently approved.' },
] as const;
