# WhatsMedi forms and conversation release candidate — 11 November 2026

Status: source implementation verified in isolation; NOT live activation evidence.

## Delivered source changes

- 108 categorized request-intake templates registered in the existing flow gallery. Each uses the existing engine, explicit intake consent, button choices, actual selected-answer summaries, correction, cancellation and a governed handoff.
- Seeker forms first offer English or Hindi. Subsequent visible prompts use the chosen language. Provider forms and the existing ProviderVerse template use English.
- Ordinary text onboarding now asks language before name, uses Hindi prompts/commands for Hindi seekers and forces provider onboarding to English, including language edits.
- Existing provider onboarding category, credential, identity and activation boundaries remain in place. No homepage architecture changes.
- Public contact email changed to whatsmedi@gmail.com.

## Scope and limits

The 108 templates are short request-intake forms, not 108 completed transactional workflows. They capture routing preferences only. Clinical intake, prescription upload, identity documents, payment details and record access are deliberately passed to existing authenticated workflows. Provider setup still uses the established tailored business-intake template; category-specific licence checks and self-service connection/offboarding execution require live backend proof.

Forms are available as source gallery templates. Existing database-cloned flows do NOT change automatically when their source template changes. Installation, active-flow conflict review, channel testing and activation must occur against the actual tenant. No production data, environment settings, Meta templates or WaPilot settings were changed by this patch.

The ordinary signed onboarding adapter still accepts text only and queues replies. These new button flows use the existing flow runner. Do not claim the text adapter sends interactive prompts or that its outbox is delivered. Check dispatch precedence between text onboarding and active flows before enabling both for the same entry keyword.

## Verification

- 152 tests passed across onboarding-text, signed-onboarding, existing provider-template and new form-template suites.
- Existing activation validator checked every generated form. Additional native checks covered graph edges, duplicate keys, body lengths, button/list limits, Hindi continuity, opt-out and provider language enforcement.
- Targeted strict TypeScript check passed for all changed implementation modules.
- Tests used an isolated dependency installation (Vitest 5.1.0, TypeScript 7.0.2); the full canonical dependency tree/build and hosted browser flows were not run.
- Read-only audit covered 948 source files under src/, messages/ and apps/master-website/src/ (text/code/HTML/SVG/CSS/JSON, non-tests, individual files under 300 KB). One matching public source file was found and corrected: contact.html. This does not audit raster image text, Meta business/app identity, external dashboards, archived messages, compiled deployments, database templates or other repositories.

## Observed launch blockers

- The supplied immutable deployment URL redirected unauthenticated visitors to Vercel login.
- The Vercel project reported SSO protection enabled for all deployments and live=false at inspection time.
- WaPilot transport source explicitly reports contract_unverified for delivery receipts. No real inbound/outbound WaPilot test was performed.
- A URL parameter such as verified=true is not authentication and must never bypass server verification.

## Activation acceptance for 12 November 2026

1. Build the immutable candidate with canonical dependencies and review the exact diff.
2. Confirm the intended public production domain, supported routes, privacy/support pages and public access; keep private provider/account routes authenticated.
3. Install required source templates into the correct tenant as drafts. Use exact isolated keywords from trigger_config; do not activate all 108 without checking routing conflicts.
4. Test one English seeker, one Hindi seeker and one provider journey on the real WhatsMedi number. Verify the language persists, buttons/list taps advance once, invalid/old taps do not change state, STOP suppresses follow-ups, and retries create no duplicate requests.
5. Prove one pharmacy provider can authenticate, upload private credentials, pass verification and connect/disconnect an eligible WhatsApp integration. Unsupported steps must remain unavailable.
6. Prove one pharmacy request through secure prescription intake when required, pharmacist review, verified availability, quote confirmation and real fulfilment status. A received request is not an accepted order.
7. Validate outbound delivery receipts, failed-send retry and authenticated status recovery. Only then activate the individually proven journeys.

## Media

Reuse approved WhatsMedi assets unchanged. No new raster media or logos were generated. Raster assets still need visual inspection for old branding. Do not place patient documents in public media buckets or use competitor screenshots/logos as WhatsMedi brand assets.
