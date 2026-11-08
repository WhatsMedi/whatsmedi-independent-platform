import { CORE_PRODUCT_DETAILS, PRODUCT_DETAILS, PROVIDER_JOURNEYS, SEEKER_JOURNEYS, PUBLIC_CATALOG } from './public-catalog';
import { PUBLIC_NAVIGATION } from './navigation-registry';
import { PUBLIC_UTILITY_LINKS } from './plg-contract';
import inventory from './route-inventory.json';

/** IA is descriptive. Never use this registry to grant access or publish SEO URLs. */
export type IaBoundary = 'public-information' | 'identity-entry' | 'restricted-preview' | 'authenticated-person' | 'authenticated-organisation' | 'internal-review-required';
export type IaProduct = 'platform' | 'health' | 'clinical-copilot' | 'one' | 'ai-platform' | 'shared-intelligence';
export type IaDestination = Readonly<{
  id: string; label: string; href: string; product: IaProduct; audience: readonly string[];
  section: string; purpose: string; boundary: IaBoundary;
  implementation: 'existing-source' | 'planned'; indexable: false;
  entryFrom: readonly string[]; continueTo: readonly string[];
}>;
function destination(id: string, label: string, href: string, product: IaProduct, section: string, purpose: string, boundary: IaBoundary = 'public-information', audience: readonly string[] = ['seekers', 'providers', 'ecosystem']): IaDestination {
  return { id, label, href, product, audience, section, purpose, boundary, implementation: 'existing-source', indexable: false, entryFrom: ['/'], continueTo: boundary === 'public-information' ? ['/whatsmedi-ai', '/signup'] : ['/help'] };
}
const productIds: Record<string, IaProduct> = { 'whatsmedi-health': 'health', 'clinical-copilot': 'clinical-copilot', 'whatsmedi-one': 'one', 'healthcare-ai-platform': 'ai-platform', medcaregpt: 'shared-intelligence' };

export const IA_PRODUCTS = CORE_PRODUCT_DETAILS.map(([slug, label]) => ({ id: productIds[slug], label, href: `/products/${slug}` }));
export const IA_DESTINATIONS: readonly IaDestination[] = [
  destination('home', 'WhatsMedi', '/', 'platform', 'Home', 'Start the healthcare relationship; preserve approved homepage.'),
  ...[['products','Products'],['seekers','Seekers'],['providers','Providers'],['solutions','Solutions'],['ai-platform','AI Platform'],['resources','Resources'],['trust','Trust'],['about','Company']].map(([slug,label]) => destination(`hub-${slug}`,label,`/${slug}`,slug === 'seekers' ? 'health' : slug === 'providers' ? 'one' : 'platform',label,'Explain this area and route to the relevant existing journey.')),
  ...PRODUCT_DETAILS.map(([slug,label,summary]) => destination(`product-${slug}`,label,`/products/${slug}`,productIds[slug] ?? 'platform','Products',summary)),
  destination('medcaregpt-experience','MedCareGPT','/medcaregpt','shared-intelligence','Products','Dedicated intelligence presentation and existing workspace entry; distinct from the product explanation page.'),
  ...SEEKER_JOURNEYS.map(([slug,label,summary]) => destination(`seeker-${slug}`,label,`/seekers/${slug}`,'health','Seekers',summary,'public-information',['seekers','caregivers'])),
  ...PROVIDER_JOURNEYS.map(([slug,label,href]) => destination(`provider-${slug}`,label,href,'one','Providers',`Explain the ${label} pathway and verification requirements.`,'public-information',['providers'])),
  ...PUBLIC_CATALOG.map(item => destination(`explore-${item.id}`,item.title,`/explore/${item.id}`,'platform',item.family,item.summary,'public-information',[item.audience])),
  ...PUBLIC_UTILITY_LINKS.map(item => destination(`utility-${item.href.slice(1)}`,item.label,item.href,'platform','Support','Provide the stated information without implying an operational service.')),
  destination('medimitra','MediMitra','/medimitra','platform','Partners','Explain partner early access and clearly labelled planned capabilities.'),
  ...[['login','Log in'],['signup','Sign up'],['forgot-password','Recover access'],['reset-password','Reset password']].map(([slug,label]) => destination(`identity-${slug}`,label,`/${slug}`,'platform','Identity','Establish or recover identity; signup does not grant provider authority.','identity-entry')),
  destination('identity-name','Complete your name','/auth/name','platform','Identity','Save a missing display name after verified sign-in; no role or healthcare authority is granted.','authenticated-person',['authenticated users']),
  destination('ask','Ask WhatsMedi','/whatsmedi-ai','health','Seeker workspace','Existing synthetic conversation preview; not evidence of released clinical AI.','restricted-preview',['seekers','authorised testers']),
  destination('provider-workspace','WhatsMedi One','/provider','one','Provider workspace','Authorised organisation dashboard, onboarding and existing value projection.','authenticated-organisation',['providers','staff']),
  ...[['health-map','HealthMap'],['patients','Patients'],['appointments','Appointments'],['follow-ups','Follow-ups'],['services','Services'],['ai-workforce','AI Assistant'],['handoff','Handoffs']].map(([slug,label]) => destination(`one-${slug}`,label,`/provider/${slug}`,'one','Provider workspace','Existing route; enforce actual organisation permissions and capability availability.','authenticated-organisation',['providers','staff'])),
  ...[['dashboard','Overview'],['inbox','Inbox'],['contacts','Contacts'],['pipelines','Pipelines'],['automations','Automations'],['flows','Flows'],['broadcasts','Broadcasts'],['agents','AI configuration'],['notifications','Notifications'],['settings','Settings']].map(([slug,label]) => destination(`crm-${slug}`,label,`/${slug}`,'one','Operational workspace','Existing account workspace; organisational scope and server authorisation required.','authenticated-organisation',['authorised staff'])),
  destination('build-control','Build control','/build-control','platform','Internal operations','Internal engineering destination; access enforcement requires separate review.','internal-review-required',['authorised operators']),
];

export type WorkspaceArea = Readonly<{ label: string; destinationId: string | null; state: 'existing' | 'partial' | 'planned'; placement: string; requirement: string }>;
export const IA_WORKSPACES: Readonly<Record<string, readonly WorkspaceArea[]>> = {
  seeker: [
    { label: 'Ask', destinationId: 'ask', state: 'partial', placement: 'Primary sidebar', requirement: 'Existing synthetic preview; authorised personal context and operational actions need independent verification.' },
    { label: 'Today', destinationId: null, state: 'partial', placement: 'Primary sidebar', requirement: 'Today is available as a panel in /whatsmedi-ai using the existing authenticated continuity API; no dedicated route or new authority is created.' },
    { label: 'Next', destinationId: null, state: 'partial', placement: 'Primary sidebar', requirement: 'Next is available as a read-only panel in /whatsmedi-ai using authenticated continuity; recommendation review and execution remain separate.' },
    { label: 'My Health', destinationId: null, state: 'partial', placement: 'Primary sidebar', requirement: 'Authenticated read-only conditions, medicines, allergies and document metadata in the existing workspace; uploads, corrections and full Health Orbit remain pending.' },
    { label: 'My Care', destinationId: null, state: 'partial', placement: 'Primary sidebar', requirement: 'Authenticated read-only journeys, appointments, follow-ups and outcomes in the existing workspace; transaction actions and complete tracking remain pending.' },
    { label: 'Family', destinationId: null, state: 'planned', placement: 'Primary sidebar', requirement: 'Recipient-scoped delegated authority before exposing family records.' },
  ],
  provider: [
    { label: 'Overview', destinationId: 'provider-workspace', state: 'existing', placement: 'Primary navigation', requirement: 'Existing authenticated composition.' },
    { label: 'Inbox', destinationId: 'crm-inbox', state: 'existing', placement: 'Primary navigation', requirement: 'Show only when existing capability and permissions permit.' },
    { label: 'Work', destinationId: 'one-appointments', state: 'partial', placement: 'Primary navigation', requirement: 'Appointments exist; aggregate only supported category workflows, not a universal appointment model.' },
    { label: 'Patients', destinationId: 'one-patients', state: 'existing', placement: 'Primary navigation', requirement: 'Authorised person and organisation scope.' },
    { label: 'Services', destinationId: 'one-services', state: 'existing', placement: 'Primary navigation', requirement: 'Existing service configuration and permissions.' },
    { label: 'AI Assistant', destinationId: 'one-ai-workforce', state: 'partial', placement: 'Primary navigation', requirement: 'Route existence does not prove active agents.' },
    { label: 'Value', destinationId: 'provider-workspace', state: 'partial', placement: 'Overview section', requirement: 'Existing value projection; no fabricated attribution.' },
    { label: 'Settings', destinationId: 'crm-settings', state: 'existing', placement: 'Account navigation', requirement: 'Existing account permissions; complete lifecycle controls require separate verification.' },
  ],
  clinician: [{ label: 'Clinical Copilot', destinationId: null, state: 'planned', placement: 'Authorised clinician context', requirement: 'Public product page exists; operational clinician review workspace is a separate acceptance item.' }],
  developer: [{ label: 'Developer console', destinationId: null, state: 'planned', placement: 'Authorised developer context', requirement: 'Existing API handlers and documentation directions do not establish a released self-service console.' }],
};

export const IA_BOUNDARY_RULES = {
  public: 'Informational pages contain no person-specific health or operational records.',
  identity: 'Authentication establishes identity; membership, consent and capability independently authorise access.',
  private: 'Every protected API enforces actor, subject, tenant and purpose. Hidden navigation is not security.',
  search: 'Public content search and protected health/operational search have separate scopes.',
  seo: 'Navigation presence does not authorise indexing. Existing sitemap publication controls remain unchanged.',
  continuity: 'WhatsApp and web use the same authorised identity and journey; secure steps return to the same relationship.',
} as const;

export function iaDestination(id: string) { return IA_DESTINATIONS.find(item => item.id === id); }
export const IA_SOURCE_INVENTORY = inventory;
export { PUBLIC_NAVIGATION };
