/** Canonical pharmacy workflow and capability evidence contract. */
export type PharmacyCapabilityStatus = 'TESTED' | 'DEMO' | 'PLANNED' | 'UNAVAILABLE';

export const PHARMACY_WORKFLOW_STAGES = [
  'Authenticated customer request',
  'Private prescription intake (when required)',
  'Pharmacist review and compliance decision',
  'Availability or quote preparation',
  'Consent-bound customer approval',
  'Order conversion only after approved quote',
  'Pharmacist final check and fulfilment status',
  'Support, refill and reorder follow-up',
] as const;

export const PHARMACY_OUTCOMES = [
  ['Get Found', 'A future local-presence and pharmacy discovery direction, subject to verified profiles and publication approval.', 'PLANNED', '/pharmacy'],
  ['Get Customers', 'A governed request and discovery journey that keeps pharmacy review and customer confirmation explicit.', 'DEMO', '/pharmacy/request'],
  ['Run the Business', 'Role-aware operations, request review and value reporting through existing provider contracts.', 'TESTED', '/provider'],
  ['Keep Customers', 'Refill, reorder and follow-up directions that remain consent-aware and pharmacist-controlled.', 'PLANNED'],
  ['Grow Smarter', 'A governed digital-growth direction for approved pharmacy teams; no public growth claim is activated.', 'TESTED', '/pharmacy'],
] as const satisfies ReadonlyArray<readonly [string, string, PharmacyCapabilityStatus, string?]>;

export const PHARMACY_CAPABILITIES = [
  ['WhatsMedi Pharmacy Network™', 'A future network direction for verified independent pharmacies. Public listings, serviceability and participating-store claims remain disabled until verification and publication gates pass.', 'PLANNED'],
  ['Pharmacy Partner™', 'Pharmacy owners can review the partner direction and use the existing authenticated onboarding boundary. A public registration does not activate a pharmacy, licence or regulated service.', 'TESTED'],
  ['Pharmacy Marketplace™ and Smart Match™', 'A discovery concept for matching a request to an eligible, verified pharmacy. The local page does not represent live inventory, coverage or participating stores.', 'DEMO'],
  ['Pharmacy OS™', 'A direction for request review, fulfilment coordination and operational status. The existing provider workspace remains the accountable operational surface.', 'PLANNED'],
  ['Pharmacy AI™', 'A governed automation direction for pharmacy teams. It does not prescribe, approve dispensing, make clinical decisions or send autonomous actions.', 'PLANNED'],
  ['WhatsApp-first communication', 'WhatsApp may be used as an approved communication channel after service configuration, consent and Meta webhook verification. The public page does not claim a live WhatsApp workflow.', 'UNAVAILABLE'],
  ['Secure medicine request-to-delivery journey', 'The intended sequence is request → pharmacist review → availability or quote → customer confirmation → fulfilment status. No order, payment or delivery is created by this page.', 'DEMO'],
  ['Pharmacy CRM and customer retention', 'The existing provider workspace and governed service contracts provide the boundary for future customer relationships, permissions and audit evidence.', 'TESTED'],
  ['My Pharmacy™, Refills and Reorders', 'Refill and reorder are future consent-aware journeys. No previous order history or automatic refill is loaded in this public preview.', 'UNAVAILABLE'],
  ['Local Presence™ and reputation management', 'A future digital-growth direction for approved business profiles and local visibility. No external profile is changed from this page.', 'PLANNED'],
  ['WhatsMedi Value Ledger™', 'A provider-facing accounting and activity direction using the existing value-ledger boundary. Public pharmacy metrics are not fabricated here.', 'TESTED'],
  ['Pricing and commercial model', 'Commercial terms are not published. Pricing, fees, payments and settlement require an approved commercial and operational contract.', 'UNAVAILABLE'],
  ['Trust, compliance and FAQs', 'Pharmacy workflows require verified roles, applicable licences, consent, auditability and pharmacist accountability. This page is not legal or regulatory advice.', 'PLANNED'],
] as const satisfies ReadonlyArray<readonly [string, string, PharmacyCapabilityStatus]>;
