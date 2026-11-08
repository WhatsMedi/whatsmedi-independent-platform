# WhatsMedi canonical information architecture

Scope: architecture and source-route existence. This register does not grant access, publish URLs, or certify operational availability.

## Authority

One existing whatsmedi-independent-platform project. Original locked deployment remains the visual/brand reference; the newer deployment is the current Preview. Existing homepage and brand files are unchanged by this IA patch.

## Products

| Product | Existing destination |
|---|---|
| WhatsMedi Health™ | `/products/whatsmedi-health` |
| WhatsMedi Clinical Copilot™ | `/products/clinical-copilot` |
| WhatsMedi One™ | `/products/whatsmedi-one` |
| WhatsMedi Healthcare AI Platform™ | `/products/healthcare-ai-platform` |

## Public navigation

| Menu | Destinations |
|---|---|
| Products | Products overview (`/products`); WhatsMedi Health™ (`/products/whatsmedi-health`); WhatsMedi Clinical Copilot™ (`/products/clinical-copilot`); WhatsMedi One™ (`/products/whatsmedi-one`); WhatsMedi Healthcare AI Platform™ (`/products/healthcare-ai-platform`); Powered by MedCareGPT™ — shared intelligence (`/products/medcaregpt`) |
| Seekers | For seekers (`/seekers`); How it works (`/how-it-works`); Seeker plans (`/pricing#seekers`); Ask a Health Question (`/seekers/ask-health-question`); Understand a Symptom (`/seekers/understand-symptom`); Understand a Medical Report (`/seekers/understand-medical-report`); Take a Health Check (`/seekers/health-check`); Build Healthier Habits (`/seekers/healthier-habits`); Manage Family Health (`/seekers/family-health`); Find and Navigate Care (`/seekers/find-care`); Follow Up and Stay Connected (`/seekers/follow-up`) |
| Providers | For providers (`/providers`); Self-service activation (`/signup?role=provider`); Provider plans (`/pricing#providers`); Hospitals (`/providers/hospitals`); Doctors (`/providers/doctors`); Clinics (`/providers/clinics`); Optical (`/providers/optical`); Dental (`/providers/dental`); Diagnostics (`/providers/diagnostics`); PhlebGo™ — Phlebotomists & PhleboPreneurs™ (`/providers/phlebotomists`); Pharmacies (`/providers/pharmacies`); Homecare (`/providers/homecare`); Ambulance Services (`/providers/ambulance-services`); Rehabilitation (`/providers/rehabilitation`); Wellness (`/providers/wellness`); Allied Healthcare (`/providers/allied-healthcare`); Specialty Care (`/providers/specialty-care`) |
| Solutions | All Healthcare Solutions (`/solutions`); Personal & Family Health (`/seekers`); Healthcare Provider Solutions (`/providers`); Healthcare Service Networks (`/explore/care-navigation`); Enterprise & Population Health (`/explore/enterprise`); Insurance & Payer Solutions (`/explore/payers`); Healthcare AI & Integrations (`/ai-platform`) |
| Explore | AI Platform & Developers (`/ai-platform`); WhatsMedi Healthcare AI Platform™ (`/products/healthcare-ai-platform`); Powered by MedCareGPT™ (`/products/medcaregpt`); Healthcare AI (`/explore/healthcare-ai`); Healthcare AI Agents (`/explore/ai-agents`); Developers & APIs (`/explore/developers`); Integrations & Interoperability (`/explore/integrations`); Resources & Learning (`/resources`); Research & Evaluations (`/explore/research`); Customer Stories (`/explore/stories`); News (`/explore/news`); Release Notes (`/explore/release`); Help (`/help`); Service availability (`/status`); Trust, Safety & Privacy (`/trust`); Company (`/about`) |

## Workspace structure

### Seeker

| Area | Source state | Destination ID | Requirement |
|---|---|---|---|
| Ask | partial | ask | Existing synthetic preview; authorised personal context and operational actions need independent verification. |
| Today | partial | No dedicated destination yet | Today is a panel in /whatsmedi-ai using the existing authenticated continuity API; no dedicated route or new authority is created. |
| Next | partial | No dedicated destination yet | Next is a read-only panel in /whatsmedi-ai using authenticated continuity; recommendation review and execution remain separate. |
| My Health | planned | No dedicated destination yet | Authorised Health Orbit/Vault projection; no new health store. |
| My Care | planned | No dedicated destination yet | Unified journey projection over existing requests and transaction records. |
| Family | planned | No dedicated destination yet | Recipient-scoped delegated authority before exposing family records. |

### Provider

| Area | Source state | Destination ID | Requirement |
|---|---|---|---|
| Overview | existing | provider-workspace | Existing authenticated composition. |
| Inbox | existing | crm-inbox | Show only when existing capability and permissions permit. |
| Work | partial | one-appointments | Appointments exist; aggregate only supported category workflows, not a universal appointment model. |
| Patients | existing | one-patients | Authorised person and organisation scope. |
| Services | existing | one-services | Existing service configuration and permissions. |
| AI Assistant | partial | one-ai-workforce | Route existence does not prove active agents. |
| Value | partial | provider-workspace | Existing value projection; no fabricated attribution. |
| Settings | existing | crm-settings | Existing account permissions; complete lifecycle controls require separate verification. |

### Clinician

| Area | Source state | Destination ID | Requirement |
|---|---|---|---|
| Clinical Copilot | planned | No dedicated destination yet | Public product page exists; operational clinician review workspace is a separate acceptance item. |

### Developer

| Area | Source state | Destination ID | Requirement |
|---|---|---|---|
| Developer console | planned | No dedicated destination yet | Existing API handlers and documentation directions do not establish a released self-service console. |

## Canonical destinations

| Destination | Product | Audience | Boundary | Purpose |
|---|---|---|---|---|
| WhatsMedi (`/`) | platform | seekers, providers, ecosystem | public-information | Start the healthcare relationship; preserve approved homepage. |
| Products (`/products`) | platform | seekers, providers, ecosystem | public-information | Explain this area and route to the relevant existing journey. |
| Seekers (`/seekers`) | health | seekers, providers, ecosystem | public-information | Explain this area and route to the relevant existing journey. |
| Providers (`/providers`) | one | seekers, providers, ecosystem | public-information | Explain this area and route to the relevant existing journey. |
| Solutions (`/solutions`) | platform | seekers, providers, ecosystem | public-information | Explain this area and route to the relevant existing journey. |
| AI Platform (`/ai-platform`) | platform | seekers, providers, ecosystem | public-information | Explain this area and route to the relevant existing journey. |
| Resources (`/resources`) | platform | seekers, providers, ecosystem | public-information | Explain this area and route to the relevant existing journey. |
| Trust (`/trust`) | platform | seekers, providers, ecosystem | public-information | Explain this area and route to the relevant existing journey. |
| Company (`/about`) | platform | seekers, providers, ecosystem | public-information | Explain this area and route to the relevant existing journey. |
| WhatsMedi Health™ (`/products/whatsmedi-health`) | health | seekers, providers, ecosystem | public-information | A seeker/family-facing health-understanding direction. |
| WhatsMedi Clinical Copilot™ (`/products/clinical-copilot`) | clinical-copilot | seekers, providers, ecosystem | public-information | A professional AI-assistance direction for verified clinicians. |
| WhatsMedi One™ (`/products/whatsmedi-one`) | one | seekers, providers, ecosystem | public-information | A provider workspace direction for accountable engagement and coordination. |
| WhatsMedi Healthcare AI Platform™ (`/products/healthcare-ai-platform`) | ai-platform | seekers, providers, ecosystem | public-information | A governed connectivity and infrastructure direction. |
| MedCareGPT™ (`/products/medcaregpt`) | shared-intelligence | seekers, providers, ecosystem | public-information | Shared healthcare intelligence direction with governed synthetic preview only. |
| MedCareGPT (`/medcaregpt`) | shared-intelligence | seekers, providers, ecosystem | public-information | Dedicated intelligence presentation and existing workspace entry; distinct from the product explanation page. |
| Ask a Health Question (`/seekers/ask-health-question`) | health | seekers, caregivers | public-information | A safe, information-first starting point; no diagnosis or treatment is provided. |
| Understand a Symptom (`/seekers/understand-symptom`) | health | seekers, caregivers | public-information | A future guided-understanding journey, subject to safety and clinical review. |
| Understand a Medical Report (`/seekers/understand-medical-report`) | health | seekers, caregivers | public-information | A future report-understanding direction; no report upload or interpretation is active. |
| Take a Health Check (`/seekers/health-check`) | health | seekers, caregivers | public-information | A future health-check journey; no assessment or medical result is active. |
| Build Healthier Habits (`/seekers/healthier-habits`) | health | seekers, caregivers | public-information | A future continuity and habit-support direction. |
| Manage Family Health (`/seekers/family-health`) | health | seekers, caregivers | public-information | A future consent-based family coordination direction. |
| Find and Navigate Care (`/seekers/find-care`) | health | seekers, caregivers | public-information | A future care-discovery direction; no booking or provider network is active. |
| Follow Up and Stay Connected (`/seekers/follow-up`) | health | seekers, caregivers | public-information | A future follow-up direction; no messaging service is active. |
| Hospitals (`/providers/hospitals`) | one | providers | public-information | Explain the Hospitals pathway and verification requirements. |
| Doctors (`/providers/doctors`) | one | providers | public-information | Explain the Doctors pathway and verification requirements. |
| Clinics (`/providers/clinics`) | one | providers | public-information | Explain the Clinics pathway and verification requirements. |
| Optical (`/providers/optical`) | one | providers | public-information | Explain the Optical pathway and verification requirements. |
| Dental (`/providers/dental`) | one | providers | public-information | Explain the Dental pathway and verification requirements. |
| Diagnostics (`/providers/diagnostics`) | one | providers | public-information | Explain the Diagnostics pathway and verification requirements. |
| PhlebGo™ — Phlebotomists & PhleboPreneurs™ (`/providers/phlebotomists`) | one | providers | public-information | Explain the PhlebGo™ — Phlebotomists & PhleboPreneurs™ pathway and verification requirements. |
| Pharmacies (`/providers/pharmacies`) | one | providers | public-information | Explain the Pharmacies pathway and verification requirements. |
| Homecare (`/providers/homecare`) | one | providers | public-information | Explain the Homecare pathway and verification requirements. |
| Ambulance Services (`/providers/ambulance-services`) | one | providers | public-information | Explain the Ambulance Services pathway and verification requirements. |
| Rehabilitation (`/providers/rehabilitation`) | one | providers | public-information | Explain the Rehabilitation pathway and verification requirements. |
| Wellness (`/providers/wellness`) | one | providers | public-information | Explain the Wellness pathway and verification requirements. |
| Allied Healthcare (`/providers/allied-healthcare`) | one | providers | public-information | Explain the Allied Healthcare pathway and verification requirements. |
| Specialty Care (`/providers/specialty-care`) | one | providers | public-information | Explain the Specialty Care pathway and verification requirements. |
| WhatsMedi homepage (`/explore/page`) | platform | Seekers, providers and the ecosystem | public-information | The public starting point for the WhatsMedi pre-launch experience. |
| WhatsMedi products (`/explore/product`) | platform | Every healthcare relationship | public-information | Four connected product directions on one shared platform. |
| Powered by MedCareGPT™ (`/explore/medcaregpt`) | platform | Shared intelligence engine | public-information | The shared healthcare intelligence layer behind the four WhatsMedi products; the public site does not offer live clinical AI. |
| For seekers and families (`/explore/seekers`) | platform | People exploring health information | public-information | A future health-understanding and care-navigation direction. |
| For healthcare providers (`/explore/providers`) | platform | Healthcare organizations and clinicians | public-information | A future accountable provider-workspace direction. |
| Provider categories (`/explore/provider-categories`) | platform | Healthcare service organizations | public-information | A local review index for future category journeys; no category service is operational. |
| Healthcare AI (`/explore/healthcare-ai`) | platform | Healthcare ecosystem | public-information | A governed healthcare AI platform direction with safety and authorization boundaries. |
| AI agents (`/explore/ai-agents`) | platform | Teams and developers | public-information | A local draft describing future governed agent patterns; no agent is publicly available. |
| Healthcare solutions (`/explore/solutions`) | platform | Healthcare ecosystems | public-information | A connected healthcare journey from question to an authorized next step. |
| Health information journeys (`/explore/health-conditions`) | platform | Seekers and families | public-information | A reviewable local draft for future health-information navigation; not clinical advice. |
| Preventive health (`/explore/preventive-health`) | platform | Seekers and families | public-information | A reviewable local draft for future preventive-health learning journeys. |
| Family health (`/explore/family-health`) | platform | Families and caregivers | public-information | A reviewable local draft for future authorized family-health coordination. |
| Diagnostics (`/explore/diagnostics`) | platform | Diagnostic providers | public-information | A reviewable local draft for future diagnostic-provider workflows. |
| Pharmacy network (`/explore/pharmacy-network`) | platform | Pharmacy providers | public-information | A reviewable local draft for future pharmacy-network connections. |
| Home care (`/explore/homecare`) | platform | Home-care providers | public-information | A reviewable local draft for future home-care coordination. |
| Care navigation (`/explore/care-navigation`) | platform | Seekers and families | public-information | A reviewable local draft for future care-discovery and navigation. |
| Whole health (`/explore/wholehealth`) | platform | Seekers and families | public-information | A reviewable local draft for future continuity and wellbeing experiences. |
| Enterprise solutions (`/explore/enterprise`) | platform | Healthcare organizations | public-information | A reviewable local draft for future organization-level workflows. |
| Payer solutions (`/explore/payers`) | platform | Payer organizations | public-information | A reviewable local draft; no payer workflow or transaction is active. |
| Developers (`/explore/developers`) | platform | Developers and integration partners | public-information | A local draft for future governed developer access; documentation is not publicly released. |
| Integrations (`/explore/integrations`) | platform | Integration partners | public-information | A local draft for future authorized integration patterns; no integration is active. |
| Partners (`/explore/partners`) | platform | Healthcare ecosystem partners | public-information | A local draft for future partnerships; no partnership is represented as active. |
| Healthcare guides (`/explore/healthcare-guides`) | platform | Seekers and families | public-information | A local draft resource family; it contains no clinical education content. |
| Provider guides (`/explore/provider-guides`) | platform | Healthcare providers | public-information | A local draft resource family; it contains no operational guidance. |
| Research (`/explore/research`) | platform | Healthcare ecosystem | public-information | A local draft research area; no study or evidence claim is published. |
| Stories (`/explore/stories`) | platform | WhatsMedi community | public-information | A local draft stories area; no customer or partner story is published. |
| News (`/explore/news`) | platform | WhatsMedi community | public-information | A local draft newsroom area; no announcements are published. |
| Release notes (`/explore/release`) | platform | Product users | public-information | A local draft release area; it does not represent a production release. |
| Frequently asked questions (`/explore/faq`) | platform | Website visitors | public-information | A local draft navigation area pending approved public answers. |
| Safety (`/explore/safety`) | platform | All audiences | public-information | WhatsMedi is pre-launch and does not provide clinical diagnosis, treatment or autonomous decisions. |
| Privacy (`/explore/privacy`) | platform | All audiences | public-information | A local draft privacy information area pending approved legal text. |
| Security (`/explore/security`) | platform | All audiences | public-information | A local draft security information area pending approved security text. |
| Company (`/explore/company`) | platform | All audiences | public-information | WhatsMedi™ — The Interface of Healthcare. |
| How it works (`/how-it-works`) | platform | seekers, providers, ecosystem | public-information | Provide the stated information without implying an operational service. |
| Plans & pricing (`/pricing`) | platform | seekers, providers, ecosystem | public-information | Provide the stated information without implying an operational service. |
| Help (`/help`) | platform | seekers, providers, ecosystem | public-information | Provide the stated information without implying an operational service. |
| Service availability (`/status`) | platform | seekers, providers, ecosystem | public-information | Provide the stated information without implying an operational service. |
| MediMitra (`/medimitra`) | platform | seekers, providers, ecosystem | public-information | Explain partner early access and clearly labelled planned capabilities. |
| Log in (`/login`) | platform | seekers, providers, ecosystem | identity-entry | Establish or recover identity; signup does not grant provider authority. |
| Sign up (`/signup`) | platform | seekers, providers, ecosystem | identity-entry | Establish or recover identity; signup does not grant provider authority. |
| Recover access (`/forgot-password`) | platform | seekers, providers, ecosystem | identity-entry | Establish or recover identity; signup does not grant provider authority. |
| Reset password (`/reset-password`) | platform | seekers, providers, ecosystem | identity-entry | Establish or recover identity; signup does not grant provider authority. |
| Ask WhatsMedi (`/whatsmedi-ai`) | health | seekers, authorised testers | restricted-preview | Existing synthetic conversation preview; not evidence of released clinical AI. |
| WhatsMedi One (`/provider`) | one | providers, staff | authenticated-organisation | Authorised organisation dashboard, onboarding and existing value projection. |
| Patients (`/provider/patients`) | one | providers, staff | authenticated-organisation | Existing route; enforce actual organisation permissions and capability availability. |
| Appointments (`/provider/appointments`) | one | providers, staff | authenticated-organisation | Existing route; enforce actual organisation permissions and capability availability. |
| Follow-ups (`/provider/follow-ups`) | one | providers, staff | authenticated-organisation | Existing route; enforce actual organisation permissions and capability availability. |
| Services (`/provider/services`) | one | providers, staff | authenticated-organisation | Existing route; enforce actual organisation permissions and capability availability. |
| AI Assistant (`/provider/ai-workforce`) | one | providers, staff | authenticated-organisation | Existing route; enforce actual organisation permissions and capability availability. |
| Handoffs (`/provider/handoff`) | one | providers, staff | authenticated-organisation | Existing route; enforce actual organisation permissions and capability availability. |
| Overview (`/dashboard`) | one | authorised staff | authenticated-organisation | Existing account workspace; organisational scope and server authorisation required. |
| Inbox (`/inbox`) | one | authorised staff | authenticated-organisation | Existing account workspace; organisational scope and server authorisation required. |
| Contacts (`/contacts`) | one | authorised staff | authenticated-organisation | Existing account workspace; organisational scope and server authorisation required. |
| Pipelines (`/pipelines`) | one | authorised staff | authenticated-organisation | Existing account workspace; organisational scope and server authorisation required. |
| Automations (`/automations`) | one | authorised staff | authenticated-organisation | Existing account workspace; organisational scope and server authorisation required. |
| Flows (`/flows`) | one | authorised staff | authenticated-organisation | Existing account workspace; organisational scope and server authorisation required. |
| Broadcasts (`/broadcasts`) | one | authorised staff | authenticated-organisation | Existing account workspace; organisational scope and server authorisation required. |
| AI configuration (`/agents`) | one | authorised staff | authenticated-organisation | Existing account workspace; organisational scope and server authorisation required. |
| Notifications (`/notifications`) | one | authorised staff | authenticated-organisation | Existing account workspace; organisational scope and server authorisation required. |
| Settings (`/settings`) | one | authorised staff | authenticated-organisation | Existing account workspace; organisational scope and server authorisation required. |
| Build control (`/build-control`) | platform | authorised operators | internal-review-required | Internal engineering destination; access enforcement requires separate review. |

## Boundaries and acceptance

- Public pages explain capabilities; private records remain behind actual server authorisation.
- Identity entry does not grant organisation membership, clinical authority, trial or paid entitlement.
- The synthetic Ask preview is not a released clinical-care workspace.
- Internal build-control access needs an explicit security review; this registry does not certify it.
- Every API source is inventoried. API authentication and object-level authorisation require their own acceptance evidence.
- Existing SEO sitemap publication remains disabled. Navigation and indexing are separate concerns.
- /medcaregpt is an intelligence presentation; /products/medcaregpt explains the shared engine. No blind redirect was introduced.
- Existing provider navigation remains permission/capability composed. This patch does not expose private destinations through the public menu.
- No dedicated seeker My Health, My Care or Family workspace is claimed as delivered. Their placement and requirements are now explicit.

## Maintenance

- Edit public navigation in src/whatsmedi/website/navigation-registry.ts. The header consumes this registry.
- Retain product, provider and seeker taxonomies in the existing public-catalog.ts.
- Maintain destination and workspace declarations in canonical-ia.ts.
- Regenerate source inventory with node scripts/execution/canonical-ia-inventory.mjs; verify with --check.
- Run canonical-ia.test.ts and existing navigation, footer and homepage regression tests.
- The JSON register is an export, not a second editable source of truth. Refresh it using the documented IA export test invocation.
