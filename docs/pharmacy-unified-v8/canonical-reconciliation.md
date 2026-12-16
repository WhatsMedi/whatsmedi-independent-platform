# V8.8 pharmacy reconciliation candidate

Canonical recovery pin: e92fc7f747552c44e93e6175deb88b8fbaaa484b
PR #22 source pin: cca863bcdad72c36ca0540811b5a3283c3151b1d
Common ancestor: b3f754cf2beff4ed0371b5386d8d71ed287f3673

Candidate only; no deployment, migration, or release approval. Original recovery ref and PR #22 are preserved. 45 PR paths: one identical, 31 clean at blob level, 13 divergent. Selected 19 clean non-overlapping paths; 25 withheld (12 clean but requiring functional reconciliation, 13 divergent). Blob equivalence does not establish semantic compatibility.

## Selected source blobs
- docs/pharmacy-unified-v8/membership-acceptance.md — 9779ecb128992610ba4312a438adefdb62fffd0d
- docs/pharmacy-unified-v8/membership-schema.review.sql — abd62c5d6cb829d42e0acd78ebfc93bc9acf55a0
- src/whatsmedi/operations/account-authorization.test.ts — 63bed7addbb972cd744127289a4472828b66419e
- src/whatsmedi/operations/account-authorization.ts — a59e01da5af3fc3e877b044cd46d83265e3390cd
- src/whatsmedi/operations/provider-signup.test.ts — d989065148bcc3d5c82a93559687b15abaf0cb86
- src/whatsmedi/pharmacy/control-tower-model.test.ts — 0f47aa93e16f09aa30d79bea61aff5afe55594f8
- src/whatsmedi/pharmacy/control-tower-model.ts — f776a2596658b8e67ceff62c9b03226d46f47b67
- src/whatsmedi/pharmacy/unified-dashboard-model.test.ts — cbb3df9e347e16ef886a72c604d5e479592bff81
- src/whatsmedi/pharmacy/unified-dashboard-model.ts — ba2dac812e6b112b41acca269bb839aa3f239888
- src/whatsmedi/pharmacy/unified-dashboard-preview.tsx — 331b99256c90cfc1c85d2177de14e217fb5a7d17
- src/whatsmedi/pharmacy/unified-mvp-catalogue.test.ts — 0d842ad8e807c5ac94829ddeb7cd25f19fbe5eba
- src/whatsmedi/pharmacy/unified-mvp-catalogue.ts — c8737fa7c3440323819de0567fd75e918ebda4d3
- src/whatsmedi/pharmacy/unified-whatsapp-command-proposal.test.ts — 9da099e0d6f737ff2d361db0d05941bd38c8c53c
- src/whatsmedi/pharmacy/unified-whatsapp-command-proposal.ts — e0a70222a8829753f12b027a5365255bc02edd81
- src/whatsmedi/pharmacy/unified-workspace-login.test.ts — 2c4e45c4c58c9347db6d1761eb005bbcc510acb9
- src/whatsmedi/pharmacy/unified-workspace-login.ts — 9f5d7cbcee3cc062e678216a242b350dd3a45d89
- src/whatsmedi/pharmacy/unified-workspace-selection.test.ts — f72befcbbdafda56e2a3800781f352993b1fdc66
- src/whatsmedi/pharmacy/unified-workspace-selection.ts — f736450a49c708951b84203d0ea711d5ea6e07ba
- src/whatsmedi/provider-experience/provider-type-registry.ts — 88abb602651c2fc8fb4aa01bfa6f7056075a3d9e

## Withheld paths
- .github/workflows/ci.yml — three-way conflict review required
- apps/master-website/tools/build-providerverse.mjs — three-way conflict review required
- apps/master-website/tools/check-providerverse.py — three-way conflict review required
- docs/pharmacy-unified-v8/digital-growth-persistence.review.sql — functional reconciliation required
- src/app/api/pharmacy/digital-growth/route-persistence.test.ts — functional reconciliation required
- src/app/api/pharmacy/digital-growth/route.ts — three-way conflict review required
- src/app/icon.test.ts — three-way conflict review required
- src/app/seekers/continuity-readback.tsx — three-way conflict review required
- src/app/whatsmedi-ai/personal-records.tsx — three-way conflict review required
- src/components/pharmacy/digital-growth-partner.tsx — three-way conflict review required
- src/whatsmedi/health-os/domain-outbox-worker.ts — three-way conflict review required
- src/whatsmedi/health-os/medication-reminders.test.ts — three-way conflict review required
- src/whatsmedi/messaging/onboarding-persistence.test.ts — three-way conflict review required
- src/whatsmedi/operations/provider-activation-authority.test.ts — functional reconciliation required
- src/whatsmedi/operations/provider-activation.ts — three-way conflict review required
- src/whatsmedi/pharmacy-bridge/authority.ts — three-way conflict review required
- src/whatsmedi/pharmacy/counter-qr-payload.test.ts — functional reconciliation required
- src/whatsmedi/pharmacy/counter-qr-payload.ts — functional reconciliation required
- src/whatsmedi/pharmacy/digital-growth-persistence-review.test.ts — functional reconciliation required
- src/whatsmedi/pharmacy/digital-growth-persistence.ts — functional reconciliation required
- src/whatsmedi/pharmacy/digital-growth-service.test.ts — functional reconciliation required
- src/whatsmedi/pharmacy/digital-growth-service.ts — functional reconciliation required
- src/whatsmedi/pharmacy/stock-connect-import.test.ts — functional reconciliation required
- src/whatsmedi/pharmacy/stock-connect-import.ts — functional reconciliation required
- src/whatsmedi/pharmacy/unified-mvp-integration.test.ts — functional reconciliation required

## Reuse decisions
- Retain canonical pharmacy-network disclosure/stock persistence, existing identity and publication gates. Do not install a second disclosure or stock store.
- Compare existing counter-poster, website-preview and stock-import implementations before porting alternatives.
- Retain canonical versions of divergent shared files until line-level review.
- Membership schema remains review-only; dashboard and command catalogue are not authorization.
- Execute fresh isolated tests against this combined tree; prior PR #22 results do not certify it.

## V8.8.1 stock, disclosure, website and QR disposition
- Retain WPN `wpn_private_disclosure_v1`, versioned draft storage and saved receipt validation. The six-column V8 stock prototype remains withheld; it does not replace the richer catalogue/batch/GTIN model or the permitted stock-only disclosure projection.
- Harden the existing importer with actual UTF-8 size enforcement and conservative formula/control-character rejection. Potentially legitimate leading signs or format characters require manual review. Existing numeric precision and hospital price semantics remain unchanged pending domain validation.
- Synchronize the existing static browser copy byte-for-byte with the canonical module and add a parity regression. Browser validation remains advisory; server-side stock projection and owner authorization remain authoritative. No new parser, data store or public service.
- Retain existing private website preview and synthetic counter-poster. Keep publication evidence, credential review and consent gates closed; do not introduce the unverified alternate pharma.whatsmedi.com public QR destination.
- Digital-growth business-hour/profile settings are distinct from statutory disclosure fields; reconcile separately before introducing persistence. No hosted schema change.

## V8.8.2 provider authority reconciliation
- Port the reviewed PR #22 branded-account guard into the current canonical provider activation service, preserving the canonical method bodies, ownership queries, MFA requirements at existing routes, and lifecycle checks. The guard covers eight internal entry boundaries including shared credential-upload context; the regression covers nine exported methods. No client role mapping or new login endpoint.
- The existing private disclosure, credentials and workspace APIs already authenticate via the canonical session and account authority. Unified workspace selection is still presentation only; do not infer a pharmacist, management or other domain membership from a generic CRM role.
- Two withheld PR #22 paths reconciled: provider-activation.ts and provider-activation-authority.test.ts. Fresh combined CI required. No migration or environment activation.

## V8.8.3 existing owner workspace coordination
- Reuse the mounted WPN dashboard and existing authenticated private status, credential and disclosure routes. Add in-page navigation; invalidate the shared status readback at the beginning and completion of credential and stock operations, including uncertain outcomes. The owner explicitly refreshes rather than showing a stale confirmed summary. Existing per-request session, MFA, account, ownership, origin and synthetic deployment guards remain unchanged. No new dashboard route or role grant. Two render regressions added; browser interactions and latest combined CI still require validation.

## V8.8.4 signed WhatsApp pharmacy guidance
- Reuse exact trilingual command aliases, existing Meta signed onboarding intake, persisted sender scope, consent and outbox receipts. Registration phrases only start normal intake; no role is granted. Completed pharmacy intake can receive fixed private-workspace guidance for five tasks and status, plus explicit blocked responses for publishing, QR and medicine commerce. No private data read, document upload or action execution in chat.
- The new guidance is default-off and requires the existing synthetic WPN preview configuration plus WHATSMEDI_WPN_WHATSAPP_GUIDANCE_ENABLED=true; no flag or transport activated. Provider intake remains English under the existing language policy; the added exact commands have English/Hindi/Hinglish guidance. Existing secure login and MFA remain authoritative. Five offline cases added; fresh CI and live channel acceptance pending.

## V8.8.5 owner-scoped compliance evidence
- Reuse the existing authenticated private workspace endpoint without expanding authorization or introducing a reporting store. Extract the readback parser into a testable module; require known verification and lifecycle states, reject contradictory fresh-stock claims and future observations. Project eight evidence categories at the last server refresh. Document review is not legal validity; seven-day stock freshness remains provisional. Publication, live QR and billing remain blocked. Four tests added; latest CI required. Organization-wide control tower still requires a separately approved management membership and scoped evidence service.

## V8.8.6 management intelligence contract
- Add an offline privacy-minimized daily aggregate projection reusing private-workspace evidence. Require an explicitly approved roster, complete single observation per roster account, exact cutoff coverage and readbacks younger than 24 hours; do not emit counts on incomplete or contradictory inputs. Re-evaluate stock freshness at report cutoff. Emit proposed responsibility groups, not actual assignments, and no account identifiers. Current synthetic readback remains synthetic; a source-declared verified label does not establish authorization or hosted verification. No acquisition conversion or delivery KPI inferred from snapshots. No cross-account query, endpoint, role grant, scheduled delivery or new store; live reporting requires a separately approved scoped management adapter. Five tests added, fresh combined CI required.


## Post-freeze reconciliation audit — 2026-12-16
Compared all 45 changed paths of PR #22 at cca863bcdad72c36ca0540811b5a3283c3151b1d against tested candidate 7419cf4e0928bbf3f4776d0f9dddf354692692b9: 21 exact matches, 24 non-identical. The DB-role review branch is a strict ancestor of PR #22 (10 commits behind); it is not a second independent merge. Fourteen other historical branches are ancestors of the tested candidate. This audit does not establish local disk completeness.

Disposition for the 24 non-identical paths:
- CI and master website build/check (3): retain the canonical workflow and more complete static provider category guides; prior twelve-category scope would regress canonical coverage. Existing CI passed at frozen pin.
- Shared application fixes (7): retain canonical icon test, continuity readback, personal records, domain outbox worker, medication reminder test, onboarding persistence test and pharmacy bridge authority. Canonical implementation includes locked favicon checks, keyed refresh, typed outbox query (nullable location typing still differs), clock-relative fixture, typed onboarding persistence and existing consent-aware identity resolver. Do not overwrite shared code.
- Provider activation (1): authority guard reconciled in V8.8.2; preserve canonical lifecycle behavior.
- Alternate QR/stock models and dependent integration test (5): retain canonical WPN equivalents; old counter QR payload, stock parser and their tests plus unified integration fixture are preserved in PR #22, not runtime dependencies.
- Digital growth service, service test, partner component (3): recover explicit boolean release evidence, reject conflicting release state, and clear the old rendered workspace after successful pause/offboard. Preserve existing WPN credential and stock workspace. Separate older storefront settings preview/request inbox wiring remains deferred; no duplicate storefront or request activation.
- Digital growth SQL, persistence adapter, persistence tests and route (5): retain the approved default-unavailable store; existing separately gated settings persistence is not installed or enabled. Review-only source remains available at old pin. No migration, new endpoint or hosted authorization.

This is a reconciliation-only correction, not new feature scope. Requires fresh combined CI. C-drive recovery branch still not found at audit time; no deletion, merge or production operation.
