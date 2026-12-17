# Universal integration architecture

WACRM owns reusable CRM, routing, communication and operational metadata. MedCareGPT owns non-authoritative interpretation/recommendations and agent reasoning. Health OS owns healthcare identity, consent, longitudinal facts, governed actions, provider relationships, commerce and authoritative outcomes. Domain-specific bridge modules never make generic CRM notes authoritative prescription records.

WhatsApp / Web / QR → authenticated WACRM tenant/routing → governed identity and consent → Health OS → MedCareGPT → WhatsMedi Next → AI Workforce permission gate → governed action → provider/CareNetwork → domain transaction → authoritative auditable outcome → minimal WACRM follow-up. Hosted WABA and genuine transaction segments are not verified locally.

Six capability domains: Identity, Family & Consent; Health Orbit; Journeys & WhatsMedi Next; Provider OS & CareNetwork; Healthcare Commerce; Governance & Outcomes.

Dependency order: canonical identity/account membership → G2 provider/journey operations → G3 healthcare records/consent → G4 governed orchestration → G5 provider supply → isolated bridge authority/outbox → local contract/API tests → sandbox commerce adapters → independent safety review → approved genuine pilot → separate signed gate/stakeholder/release decisions. Current schema assumptions are documented in 10.

G7 criteria stay distinct: G7.1 Production configuration; G7.2 Production build/runtime; G7.3 Deployment reproducibility; G7.4 Health and observability; G7.5 Operate and recover; G7.6 Safe degradation; G7.7 Scale readiness; G7.8 Hosted deployment.
