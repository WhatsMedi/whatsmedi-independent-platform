# WhatsMedi ProviderVerse implementation — 22 October 2026

## Scope and source

Base: consolidation/baseline-v1 at dbf89d8b36b918c0375afa25b6e8471926ee35b2.
This is a reviewable extension of the existing Master Website source under apps/master-website/src. It is not a reconstruction of the newer, unavailable Windows checkout. Reconcile with any unpublished Windows changes before integration. No existing route, pharmacy capability, database, provider registry or gate is replaced.

## Delivered

- ProviderVerse hub at /providers and resource centre at /provider-resources.
- Twelve dedicated category pages: doctors, clinics, hospitals, pharmacies, diagnostic-labs, imaging-centres, dentists, physiotherapists, homecare, nursing, mental-health and ambulance.
- Each category includes services, daily operations, setup, applicable credential reference categories, request-to-outcome journey, exception handling, completion evidence, team training and FAQs.
- Category IDs and credential references are read from the existing TypeScript registry by tools/build-providerverse.mjs. The generator fails if category coverage changes without a matching editorial pack.
- Hub and category calls to action reuse /partner/onboarding and preserve an allowlisted providerType. They reset the local draft view to step one when a category link is followed. Secure registration continues through the existing reviewed origin resolver and /signup?next=/provider handoff.
- Provider navigation is added to the homepage, existing global navigation renderer and existing footer. Existing pharmacy resources remain available.
- Navigation route classification and the existing sitemap are extended.
- Pages provide mobile layouts, keyboard focus, skip navigation, image alternatives, semantic headings and print styles for operating guides.

## Verification performed

- check-providerverse.py: 14 HTML documents, 12 category handoffs, 277 internal links/assets and sitemap entries passed against the base repository inventory plus local additions.
- Existing test-public-provider-onboarding.mjs: 23 assertions passed.
- Existing test-wm-runtime-config.mjs: 10 assertions passed, including missing configuration, invalid origin, HTTP and allowlist rejection.
- JavaScript syntax checks: generator, existing modified navigation/footer renderers and inline onboarding script.
- Deterministic regeneration of all provider pages.

## Verification not performed

No browser visual QA, authenticated provisioning, live Supabase operations, paid AI request, WhatsApp delivery, real provider service or production deployment was performed. This change does not fix the Windows WACRM HTTP 500. No gate is closed by publishing these information pages.

## Operational truth

The existing provider workflow packs are declarative policy, not proof of working external adapters. Credential submission, independent review, tenant permissions, consent and category-specific service activation remain in the existing backend. Pharmacy commerce and emergency dispatch remain inactive in their respective workflow packs. Mental-health workflows require enhanced access. Public copy does not claim these functions are live.

## Run checks

From a complete repository checkout:

    node apps/master-website/tools/build-providerverse.mjs
    python apps/master-website/tools/check-providerverse.py
    node apps/master-website/tools/test-public-provider-onboarding.mjs
    node apps/master-website/tools/test-wm-runtime-config.mjs

The checker can accept a JSON array of base repository paths as its first argument when checking an isolated source snapshot. In a complete checkout it reads git ls-tree HEAD and the local website files.

## Remaining release acceptance

Reconcile newer local website changes; verify visual layout and navigation on mobile and desktop; review the actual deployment origin; verify authenticated onboarding for each category; test role/tenant denial, independent review, pause and expiry; complete an accepted real service and authorised follow-up before calling any category operational end to end. Integrate through the existing eight gates. No new provider registration system or database is required.

## Follow-up hardening

- Restores the dynamically inserted provider-name field from the existing local draft after page reload; non-string or corrupt values are ignored.
- Handles clean, .html and trailing-slash onboarding routes consistently.
- Refreshes category labels and review rows after every wizard render; switching back to pharmacy removes the previous non-pharmacy review row.
- Rejects invalid saved steps and keeps the form usable when browser storage is blocked; failed saves show an explicit status message.
- Adds DOM-contract regression coverage for resume, labels, stale review cleanup, literal rendering of untrusted draft text, URL variants and malformed/blocked storage.
- Adds provider-page regeneration, drift detection, link coverage and draft regression checks to the existing Master Website CI step.

The initial PR CI run passed lint and typecheck before this follow-up. Final workflow status must be checked on the updated commit; these checks still do not establish live authenticated or service-fulfilment success.

## Service-specific operating model adaptation

Each category now has an explicit service model: relevant availability/capacity, six service stages with accountable roles, daily supported actions to configure, category-specific controls, exception handling and practical operating measures. The provider resource centre links directly to each service-stage guide. Editorial configuration lives beside the existing website generator; category IDs and coverage remain checked against the existing provider registry. This configuration grants no runtime capability and does not replace the backend workflow packs.

Doctors and clinics use appointment and queue concepts; laboratories use collection and approved-result stages; imaging uses modality scheduling; dental uses treatment stages and recall; physiotherapy uses sessions and progress reviews; homecare and nursing use assignments, visits and handovers; hospitals use department coordination; pharmacy retains professional and commerce gates; mental health retains enhanced confidentiality; ambulance content is limited to approved non-emergency coordination.

## Provider service-page redesign

All twelve category pages now use the WhatsMedi service-page layout: a service-led hero, clearly labelled illustrative workspace, in-page navigation, four service-value explanations, a category-specific guided setup question sequence and illustrative conversation, service-stage responsibility table, daily workflow, setup requirements, operating guide, team training, FAQs and calls to the existing secure onboarding path. The shared footer now speaks to all healthcare providers while retaining pharmacy resource links.

The workspace and conversation are static, explicitly labelled illustrations. They do not contain real patient/provider data, booking controls, live capacity or connected messaging. Category-specific questions are editorial guidance; the authenticated backend controls actual setup and credentials.

Validation: all fourteen generated pages and 361 internal links/assets/sitemap references pass; existing 23 public-onboarding and 10 runtime assertions plus draft-resume regressions pass. JavaScript syntax checks pass. Decorative images explicitly use empty alternative text; the header brand image retains a meaningful alternative.

Visual QA limitation: the internal preview supervisor started, but browser security policy denied access to the preview URL. No alternate browser route or bypass was attempted. The supervisor was stopped. No rendered-layout verification is claimed.
