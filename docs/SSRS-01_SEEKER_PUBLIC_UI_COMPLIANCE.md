# SSRS-01: Seeker public UI compliance and change trace
_WhatsMedi independent platform — 16 November 2026. This is a development evidence map, not release approval._

## Authority
- Governing requirements: **SSRS-01 v1.0**, additive to Master SRS v3.4.
- Preserve the canonical website, approved 12 homepage frames, master branding, eight public journey routes, six authenticated navigation heads and existing safety/consent gates.
- A static public UI never confers service, identity, provider, medical or billing permissions.

## Changes (review branch, no production deployment)
| Requirement | Implementation | Test/evidence | Status |
|---|---|---|---|
| SSRS §1.2, JY-01…08 | Homepage quick actions now show four seeker-first journeys and More exposes the other four canonical entries. | `homepage-composer.test.ts[x]` + route review | SOURCE_READY / CI_PENDING |
| SSRS §2.1 NAV-01…06 | Existing authenticated `/whatsmedi-ai` keeps Ask, Today, Next, My Health, My Care, Family. | Existing workspace tests | UNCHANGED / LIVE_PROOF_PENDING |
| SSRS §2.2 | Public `/seekers` retains all eight existing `SEEKER_JOURNEYS` paths. | Public catalogue / `/seekers` source | SOURCE_READY / HOSTED_PENDING |
| SSRS §3 SVC-01…16 | New `seeker-srs-catalog.ts` lists 16 informational seeker service heads once; `/seekers#service-heads` renders them. | `seeker-srs-catalog.test.ts` | SOURCE_READY / CI_PENDING |
| SSRS §4 DM-01…05 | The `/seekers` page describes five delivery modes, explicitly subordinate to master T0/T1/T2/T3 gates. | Service catalogue source | SOURCE_READY / CI_PENDING |
| SSRS-ID-001/003/005, UAT-04 | Synthetic web preview receives **no free-text draft in GET query parameters**. WhatsApp handoff still requires user-side review. | `homepage-composer.test.ts` + manual URL review | SOURCE_READY / E2E_PENDING |
| SSRS §2.3, NFR-01/02 | Hero keeps responsive layout and meaningful starting actions; original homepage frame order retained. | `homepage-frames.test.ts`, browser responsive QA pending | PARTIAL |
| SSRS-CA-001…016 | No new provider availability, booking, pharmacy or clinical claims introduced; provider-offer remains on `/providers`. | Screenshot/route checks pending | SOURCE_READY / LIVE_PROOF_PENDING |

## Deliberate non-changes
1. Provider trial/discount is **not deleted**; it already exists on the dedicated `/providers` route, and only its duplicate prominent placement in the seeker hero is removed.
2. Four canonical products, provider navigation, backend provider workflows, WhatsApp number, and frozen homepage frame IDs are preserved.
3. No live AI, medical report upload, provider booking, payment, treatment, emergency dispatch or other healthcare service is enabled by these frontend edits.
4. No user health records or other personal data were used in these changes.

## Remaining verification (must be evidence-backed)
- Run TypeScript, Vitest, build, page route and broken-link regression on this exact PR head.
- Visual QA at 320, 360, 390, 430, 768, 1024, 1280, 1440 and 1920px.
- Confirm no overflow and mobile More/Escape/focus/keyboard operation.
- Confirm Web preview receives no `?prompt=` or PHI and never gives a misleading clinical answer.
- Confirm `/providers` still displays the founding-provider offer.
- Confirm signed-out/private records/failed-backend states and cross-subject isolation.
- Do not merge or deploy to production until the independent G1–G8 and relevant master gates are accepted.

## Acceptance rubric
- **PASS** requires real evidence, trace, reviewer, and date.
- **PARTIAL** means implemented source or synthetic evidence only.
- **BLOCKED** means dependency or clinical/security approval not obtained.
