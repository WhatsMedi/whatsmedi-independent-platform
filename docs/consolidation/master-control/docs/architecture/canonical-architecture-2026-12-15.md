# Canonical architecture and integration status — 15 December 2026

Status: accepted architectural direction; implementation and production acceptance incomplete.

## Ownership boundaries

- Control plane: WhatsMedi/whatsmedi (main). One inventory, architecture, decision and release evidence register.
- Application source candidate: WhatsMedi/whatsmedi-independent-platform, consolidation/canonical-integration-20261215. The current default branch is unchanged.
- Communication gateway: WhatsMediHQ/wacrm. Maintain independent transport, credential, webhook and operational boundaries.
- WhatsMedi OS owns healthcare operations, identity and consent; MedCareGPT owns governed intelligence, clinical safety and agent orchestration. Do not create parallel implementations for provider categories.
- Each public website, seeker application and provider workspace must map to a pinned source path, deployment and tested environment. Separate deployment boundaries are allowed; one source of truth does not mean one giant runtime.

## Target logical structure

| Area | Ownership |
|---|---|
| 01 Governance | strategy, SRS, BRD, roadmap, decisions |
| 02 Applications | public web, Ask WhatsMedi, WhatsMedi One, admin, mobile |
| 03 WhatsMedi OS | identity, health context, provider operations, care orchestration |
| 04 MedCareGPT | intelligence, agent runtime, knowledge, guardrails |
| 05 Communication Gateway | WhatsApp, web chat, notifications, CRM adapters |
| 06 Healthcare Networks | pharmacy, diagnostics, clinical care and other approved provider modules |
| 07 Shared Services | authentication, consent, events, audit, subscription billing |
| 08 Data | schema, migrations, tenant isolation, storage |
| 09 Integrations | MCP, provider systems, governed external APIs |
| 10 Brand | master assets and shared design tokens |
| 11 Infrastructure | deployment, security, monitoring |
| 12 Testing | unit, integration, synthetic E2E, clinical safety |
| 13 Compliance | privacy, security and applicable regulatory evidence |
| 14 Release Management | version, immutable release record, acceptance, rollback |
| 15 Historical Archive | preserved unique source and evidence, not active implementation |

These categories describe logical ownership, not newly created physical directories. Keep existing working paths until import and test references can be migrated safely.

Target deployment boundaries (subject to dependency and acceptance checks): master public web, seeker application, provider workspace, platform APIs, MedCareGPT, and communications. Do not assume every boundary must be deployed on Vercel.

## Integration execution

Base: pharmacy sprint foundation 386737384f953f6367ee5f590a7944e580fdf158.
- PR #16 Pharmacy V8.3 review merged: 01108b90aecb6470bce4711712bcf286fdba0085.
- PR #17 Seeker SSRS-01 merged: 8e09bd9ed520785f82dcb07d0f53d9d355261c23.
- PR #18 Seeker growth dashboard merged: ce76f26c5f6c4cd469af2b9ba706e12bc91de659.
- PR #19 Quickstart merged: f281382a2c9a281c8aff6a320d191f046c8895ac.
- GitHub compare confirms all five source branches have zero commits ahead of integration at f281382a2c9a281c8aff6a320d191f046c8895ac.
- PR #20 launch forms and language: MERGED by two-parent commit fb37066ae46ce29a4252a1c5b982b922de047bbd. Preserved pharmacy consent-based enquiry form, added general support email, imported nine launch files. Verified exactly ten changed paths and zero commits ahead on the original launch branch.
- Existing offline CI configured for integration branch: 0516cc6eb1e2e8c86d63a88bf014527339d054d2. Initial workflow evidence: [{"id":49556786287,"status":"in_progress","conclusion":null,"name":"CI"}].

## Stop duplication

New work must enter the approved component and branch, not a new version-named Vercel project. Preserve Git ancestry and release evidence. Run duplicate scans and semantic capability review before retirement. No changes to production domains, DB, keys, credentials or original website. No deletion until dependency review, source recovery, tested restore and acceptance. No real patient or pharmacy data in Git. Publication, commerce and clinical release gates remain unchanged.

## Pending

Review other divergent branches and cross-repository unique work; compare and recover historical Vercel source; confirm CI, build and full E2E; reconcile actual deployment source; approve production promotion and safe deletion. Four vendor repositories remain reserved for handover. No actual deduplication deletion performed.

## Follow-up integration checkpoint

- Six source branches now incorporated by ancestry; no source branch deleted.
- Latest integration SHA: fb37066ae46ce29a4252a1c5b982b922de047bbd.
- CI run 49556786287 on prior SHA: in progress; latest SHA CI run 49557795009: pending at inspection. Neither accepted yet.
- codex/canonical-beta-merge: 1 unique commit, 47 changed paths including healthcare transaction and migration contracts. Manual semantic reconciliation required.
- codex/whatsmedi-web-live-p0-1b: 2 unique commits, 20 changed paths including brand assets and early-access handlers. Manual reconciliation required.
- backup/pre-consolidation-20261108-aa631bf, codex/consolidate-recovered-work-20261108, codex/reconcile-local-remote-final, codex/integrate-canonical-preview and codex/independent-preview: zero commits ahead; historical backup and current default branch remain protected. Ancestry is not a deletion authorization.
- No production deploy, live service change or deletion.

## Beta and Website P0 reconciliation checkpoint

Integration head: 970e77d674913305941cb00d7ed9565d5e76b57a. Both historical parents now have zero commits ahead by ancestry. Beta: 39 exact blob matches, 8 differing paths resolved by retaining current implementations. P0: 20 differing paths resolved by retaining current brand and strict preview-only single-origin registration contract. Original histories retained. Only two files changed relative to previous integration SHA: reconciliation evidence and one strict-origin regression test. Runtime and production unchanged. See [source reconciliation evidence](https://github.com/WhatsMedi/whatsmedi-independent-platform/blob/consolidation/canonical-integration-20261215/docs/consolidation/reconciliation-2026-12-15.md). Eight major source branches now accounted for by integration ancestry; this does not certify build, runtime, brand visual parity or all historical functionality. Full CI, cross-repository unique work, historical Vercel source recovery and deletion gates pending.
