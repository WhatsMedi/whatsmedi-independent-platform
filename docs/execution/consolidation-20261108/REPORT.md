# Canonical recovered-source consolidation — 8 November 2026

Status: PARTIAL. This source consolidation is not a production release or a claim that all work since 16 September is operational.

## Source and preservation
- Destination: WhatsMedi/whatsmedi-independent-platform, codex/independent-preview.
- Base: aa631bfe945dbc09229dab4fc6b94cc0f376f06b; backup/pre-consolidation-20261108-aa631bf preserves it.
- Canonical tree inventory is complete (2,176 file entries). Local reconstruction checked Git blob hashes, including shared brand blobs at each required path.
- Recovered IA/PLG pages and registry; login/profile/callback continuity; personal health/care readback; provider inbox and eligibility/availability; account aggregate HealthMap; optional WhatsApp conversational onboarding; recovered migration source files.
- Current homepage architecture, approved canonical branding assets/registry/metadata, AI-provider support, independence guards and existing HMAC/bridge authority preserved.
- More-button Escape focus restored. Workspace copy, retry and stable retry idempotency retained alongside recovered views.
- Existing provider context test now exercises the actual operational fixture and verification-only migration, retaining tenant, role and audit assertions.
- Old early-access branch implementation was NOT replayed: the newer canonical availability policy already checks protected preview, exact origin, privacy notice and infrastructure prerequisites.

## Validation
- Production build: PASS after rebuilding disposable build cache.
- TypeScript: PASS.
- Zero-WACRM runtime scan: PASS (1,037 source files at initial integration).
- Focused recovered-feature tests: 238/238 PASS.
- Compatibility tests after repairs: 17/17 PASS.
- Webhook regression rerun: 38/38 PASS.
- Local production server: /, /login, /help, /pricing, /site-map, /whatsapp returned HTTP 200.
- Automated browser interactions: NOT VERIFIED; browser download returned truncated bytes. HTTP and static-render assertions are narrower evidence.
- Initial broad run: 2,183 tests, 2,113 passed, 47 failed, 23 skipped. Repairs and isolated reruns supersede some failures; final broad result is recorded separately.
- Baseline comparison on the affected historical suites also fails: gate evidence expectations, duplicate Health OS fixture migration, provider category fixture and brand assertions. No failing test was skipped or relaxed to manufacture release acceptance.

## Not completed / release blockers
- Windows C drive and local-only/uncommitted work are unavailable.
- Historical whatsmedi-platform a745db7d029b6c3f4ba15fbc8734b48214934a12 has SQLite-based synthetic provider, caregiver, commercial, Homecare and Imaging workflows. Status/source inventory reviewed; those workflows have NOT been ported into the current Supabase runtime.
- Historical archive inventory and unresolved scope are included; the 75 unique archived sources are evidence, not 75 accepted runtime implementations.
- Recovered SQL is source only: no hosted schema changes performed and no clean full migration replay accepted.
- No real OAuth login, WhatsApp web identity/session bridge, live OpenAI/WaPilot roundtrip, live message delivery or real provider/patient E2E acceptance is claimed.
- No Vercel deployment or alias change performed. Production deployment remains a separate approval after review and outstanding checks.

Final broad result: **2,188 total; 2,154 passed; 11 failed; 23 skipped**. All remaining failing suites/individual assertions were reproduced on the unchanged baseline. See validation.json. Production release remains BLOCKED.

## GitHub merge-check outcome
The clean-database check failed twice before schema execution: supabase/setup-cli@v3 could not download Bun 1.3.10 (HTTP 504). Retrying the failed job did not resolve it. No migration replay or schema verification ran. PR #7 is retained as a draft; the canonical branch has NOT been merged and no deployment has occurred. Resolve this infrastructure failure and outstanding baseline assertions before release acceptance. See ci-status.json.
