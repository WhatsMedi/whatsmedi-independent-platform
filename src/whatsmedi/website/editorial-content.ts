import type { WebsiteFamily } from "@/whatsmedi/website/public-catalog";

export type EditorialContent = Readonly<{
  audience: string;
  purpose: string;
  workflow: readonly string[];
  availability: string;
}>;

const preLaunch = "This is a pre-launch direction. It does not activate a healthcare service, clinical decision, record connection, booking, or transaction.";

export const productEditorial: Record<string, EditorialContent> = {
  medcaregpt: {
    audience: "Seekers, clinicians, providers, and ecosystem teams using an authorised WhatsMedi experience.",
    purpose: "A shared intelligence layer intended to help each approved product present information clearly, preserve the right boundaries, and route users toward an appropriate next step.",
    workflow: ["Start with a defined question or task.", "Use only context the person or organisation has explicitly authorised.", "Present an understandable result with its limits and the next approved action."],
    availability: preLaunch,
  },
  "whatsmedi-health": {
    audience: "Seekers and families who want to better understand health information before speaking with a qualified professional.",
    purpose: "A health-understanding direction for questions, reports, preparation, family coordination, and finding the right care pathway.",
    workflow: ["Choose a health-information topic.", "Review plain-language information and prepare questions for a professional.", "Use a released care-navigation action only after availability and consent are confirmed."],
    availability: preLaunch,
  },
  "clinical-copilot": {
    audience: "Verified clinicians and clinical teams working within approved organisational controls.",
    purpose: "A professional assistance direction for structured preparation, documentation support, and accountable clinical workflow entry.",
    workflow: ["Verify the professional role and permitted purpose.", "Bring only authorised organisational context into an approved workflow.", "Keep clinical judgment, review, and final responsibility with qualified professionals."],
    availability: preLaunch,
  },
  "whatsmedi-one": {
    audience: "Provider organisations that need a clearer view of engagement, operations, and accountable team workflows.",
    purpose: "A provider workspace direction for care-team coordination, relationship management, and measurable operational value.",
    workflow: ["Establish the organisation, roles, and permissions.", "Configure an approved workflow around a real operational need.", "Measure outcomes only where the necessary controls and integrations are released."],
    availability: preLaunch,
  },
  "healthcare-ai-platform": {
    audience: "Developers, integration partners, and healthcare organisations designing governed technology experiences.",
    purpose: "A platform direction for connecting approved systems, policies, and workflows without bypassing identity, consent, or audit requirements.",
    workflow: ["Define the intended use and accountable owner.", "Connect only authorised data and services through approved interfaces.", "Observe usage, security, and outcome evidence before expanding access."],
    availability: preLaunch,
  },
};

export const seekerEditorial: Record<string, EditorialContent> = {
  "ask-health-question": { audience: "People seeking understandable health information.", purpose: "Help a person frame a question and identify when professional care may be appropriate.", workflow: ["Describe the topic without relying on sensitive data in an unreleased channel.", "Review information, uncertainty, and safety boundaries.", "Prepare a question or next step for a qualified professional."], availability: preLaunch },
  "understand-symptom": { audience: "People looking for safe, non-diagnostic symptom education.", purpose: "Help people recognise that symptoms need context and may require professional assessment.", workflow: ["Describe the concern in plain language.", "Review general information and escalation guidance.", "Seek urgent or professional care when appropriate."], availability: preLaunch },
  "understand-medical-report": { audience: "People preparing to discuss a medical report with a clinician.", purpose: "A future plain-language report-understanding direction that does not replace professional interpretation.", workflow: ["Identify the report and the questions it raises.", "Use a released, authorised review path only when available.", "Discuss the report and next actions with the responsible care team."], availability: preLaunch },
  "health-check": { audience: "People exploring future wellbeing and prevention journeys.", purpose: "A direction for structured reflection and preparation, not a diagnosis or medical assessment.", workflow: ["Choose a wellbeing topic.", "Review the scope and available guidance.", "Use qualified care or approved services for clinical assessment."], availability: preLaunch },
  "healthier-habits": { audience: "People building sustainable wellbeing routines.", purpose: "A future continuity direction for goals, reflection, and appropriate follow-up.", workflow: ["Set a realistic wellbeing goal.", "Review progress with context and limits.", "Escalate health concerns to a qualified professional."], availability: preLaunch },
  "family-health": { audience: "Families and caregivers navigating consent-aware coordination.", purpose: "A future family-health direction that treats permission, role clarity, and privacy as essential.", workflow: ["Clarify whose information and permission are involved.", "Coordinate only through an approved, consent-aware experience.", "Keep care decisions with the individual and qualified care team."], availability: preLaunch },
  "find-care": { audience: "People looking for a future care-discovery pathway.", purpose: "A direction for understanding options and preparing for care, not a live provider directory or booking service.", workflow: ["Define the kind of support being sought.", "Review released information and availability limits.", "Confirm services directly with qualified providers."], availability: preLaunch },
  "follow-up": { audience: "People who need a clearer way to stay connected after a healthcare interaction.", purpose: "A future follow-up direction for reminders, questions, and continuity when an approved service is available.", workflow: ["Identify the follow-up need.", "Use a released, permissioned continuity path.", "Contact the responsible care team for urgent or time-sensitive needs."], availability: preLaunch },
};

export const providerEditorial: Record<string, EditorialContent> = {
  hospitals: { audience: "Hospital teams considering governed operational workflows.", purpose: "A category direction for coordinated, accountable organisation-level experiences.", workflow: ["Define the approved workflow and owner.", "Verify organisation and role permissions.", "Introduce approved capabilities with audit and oversight."], availability: preLaunch },
  doctors: { audience: "Licensed professionals and their authorised teams.", purpose: "A category direction for professional assistance that preserves clinical responsibility.", workflow: ["Verify professional identity and purpose.", "Use only approved information and tools.", "Review every consequential output before action."], availability: preLaunch },
  clinics: { audience: "Clinic teams coordinating patient-facing and operational work.", purpose: "A category direction for dependable, team-based workflow support.", workflow: ["Define roles and service boundaries.", "Configure an approved workflow.", "Measure only authorised operational outcomes."], availability: preLaunch },
  diagnostics: { audience: "Diagnostic organisations exploring accountable workflow support.", purpose: "A category direction for operational coordination, not result interpretation or laboratory integration.", workflow: ["Define the intended operational use.", "Validate authorised access and review paths.", "Keep diagnostic responsibility with the qualified provider."], availability: preLaunch },
  optical: { audience: "Optical providers and teams exploring responsible vision-care workflows.", purpose: "A category direction for optical-care coordination without claiming a live provider network or clinical service.", workflow: ["Define the optical-care context.", "Verify organisation and role permissions.", "Release only approved workflows with professional oversight."], availability: preLaunch },
  dental: { audience: "Dental professionals and organisations exploring accountable dental workflows.", purpose: "A category direction for dental-care coordination without claiming live appointments or treatment.", workflow: ["Define the dental service boundary.", "Verify professional and organisation roles.", "Use approved workflows with human accountability."], availability: preLaunch },
  phlebotomists: { audience: "Qualified phlebotomists and verified diagnostic-collection businesses exploring PhlebGo™.", purpose: "A WhatsMedi-first direction for accountable sample-collection coordination, lab handoff and service-area operations without activating collection or dispatch.", workflow: ["Choose Join as Phlebotomist or Start as PhleboPreneur™.", "Verify qualifications, organisation or lab partnership, service area and consent-aware access.", "Use secure provider workflows for collection requests, chain-of-custody and status updates only after approval."], availability: "Early Access — collection and lab integrations are not active." },
  pharmacies: { audience: "Pharmacy organisations considering future communication and coordination workflows.", purpose: "A category direction for governed operational support without activating prescribing, dispensing, or commerce.", workflow: ["Establish organisational controls.", "Review permitted workflow scope.", "Release actions only after regulatory and service approval."], availability: preLaunch },
  homecare: { audience: "Home-care organisations exploring future coordination directions.", purpose: "A category direction for role-aware continuity and operational handoffs.", workflow: ["Identify authorised team roles.", "Define the care-coordination boundary.", "Use released tools only with consent and oversight."], availability: preLaunch },
  "ambulance-services": { audience: "Emergency transport organisations considering future operational integration.", purpose: "A category direction for preparedness and coordination, not emergency dispatch.", workflow: ["Define the operational scenario.", "Confirm accountable authority and escalation rules.", "Never substitute this page or an unreleased tool for emergency services."], availability: preLaunch },
  rehabilitation: { audience: "Rehabilitation teams exploring future continuity workflows.", purpose: "A category direction for structured follow-up and accountable team coordination.", workflow: ["Define the approved programme context.", "Establish role and consent controls.", "Review progress through released and supervised workflows."], availability: preLaunch },
  wellness: { audience: "Wellness organisations exploring responsible health-adjacent experiences.", purpose: "A category direction for clear boundaries between wellbeing support and clinical care.", workflow: ["Describe the permitted wellbeing scope.", "Avoid clinical claims or unauthorised health decisions.", "Escalate medical concerns to qualified care."], availability: preLaunch },
  "allied-healthcare": { audience: "Allied healthcare organisations and multidisciplinary teams.", purpose: "A category direction for role-aware workflow support and clearer cross-team coordination.", workflow: ["Clarify the professional role and service boundary.", "Use approved information and permissions.", "Keep accountability with the responsible professionals."], availability: preLaunch },
  "dental-optical-specialty-care": { audience: "Dental, optical, and specialty-care organisations.", purpose: "A shared category direction for approved specialty workflows without claiming a live service or provider network.", workflow: ["Choose the relevant specialty context.", "Define organisation, role, and consent requirements.", "Release only approved capabilities with responsible oversight."], availability: preLaunch },
  "specialty-care": { audience: "Specialty-care organisations and multidisciplinary teams.", purpose: "A category direction for specialty workflows that remain subject to verification, consent and release controls.", workflow: ["Choose the relevant specialty context.", "Define organisation, role and consent requirements.", "Release only approved capabilities with responsible oversight."], availability: preLaunch },
};

export const familyEditorial: Record<WebsiteFamily, EditorialContent> = {
  products: { audience: "Seekers, providers, and ecosystem participants.", purpose: "Explain the distinct WhatsMedi product directions and the shared intelligence layer without presenting them as operational services.", workflow: ["Choose the relevant product direction.", "Review intended users, boundaries, and current availability.", "Register interest only where an approved path exists."], availability: preLaunch },
  seekers: { audience: "Seekers, families, and caregivers.", purpose: "Make health information and future care-navigation directions easier to understand without replacing professional care.", workflow: ["Start with a clear question.", "Understand the information and its limits.", "Take an appropriate next step with a qualified professional when needed."], availability: preLaunch },
  providers: { audience: "Clinicians, provider organisations, and care teams.", purpose: "Describe accountable provider-workspace directions with identity, role, consent, and oversight boundaries.", workflow: ["Choose the organisation or specialty context.", "Define permitted roles and workflows.", "Expand only after release, verification, and audit controls are available."], availability: preLaunch },
  solutions: { audience: "Healthcare organisations and ecosystem partners.", purpose: "Describe how a connected healthcare journey could bring questions, understanding, discovery, and continuity together responsibly.", workflow: ["Identify the healthcare journey stage.", "Select an approved, governed workflow.", "Measure outcomes only after the related capability is released."], availability: preLaunch },
  "ai-platform": { audience: "Developers, technology partners, and healthcare organisations.", purpose: "Describe governed AI and integration directions centred on authorised context, accountable use, and operational controls.", workflow: ["Define the intended use.", "Validate identity, purpose, and permitted context.", "Review reliability, audit, and safety evidence before scale-up."], availability: preLaunch },
  resources: { audience: "Website visitors seeking reviewable learning material.", purpose: "Organise future guides, research, and updates without publishing unapproved healthcare claims or policies.", workflow: ["Choose a topic.", "Review the local-draft or approved status.", "Use authoritative clinical, legal, or operational sources where needed."], availability: preLaunch },
  trust: { audience: "All WhatsMedi audiences.", purpose: "Explain the boundaries that must govern future healthcare capabilities: privacy, safety, security, consent, and human accountability.", workflow: ["Understand the intended control.", "Check current release and policy status.", "Use only approved services within their stated scope."], availability: preLaunch },
  company: { audience: "People evaluating WhatsMedi’s direction and partnerships.", purpose: "Explain the platform vision, product boundaries, and ecosystem approach without representing future relationships as active.", workflow: ["Understand the platform direction.", "Choose the relevant audience path.", "Engage through a released or clearly labelled Early Access route."], availability: preLaunch },
};

