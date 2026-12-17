# WhatsMedi — Single canonical engineering repository

**Authoritative working branch:** consolidation/canonical-integration-20261215.
**Scope:** founder/assistant code from 16 September 2026 onward. Parag/7pixs code, repositories, production server and vendor deployment excluded. WhatsMediHQ/wacrm is included by the latest owner instruction; only the four Parag/7pixs repositories are excluded. Ambiguous ownership stays quarantined. This policy supersedes older documents describing separate control repositories. Source snapshots remain historical evidence, not parallel active implementations.

## One engineering entry point

- Active application: existing root Next.js app, src/app, src/whatsmedi, src/lib.
- Master website: apps/master-website, retained until verified route and source parity.
- Backend: supabase, migrations and separately governed Edge Functions.
- Test and release: existing CI, tests, scripts, tools.
- Governance and recovered evidence: docs/consolidation.
- [Master inventory](master-control/docs/registry/inventory-2026-12-15.json)
- [104 Vercel deployment manifest reconciliation](master-control/docs/registry/source-manifest-reconciliation-2026-12-15.json)
- [System acceptance register (imported historical checkpoint)](master-control/docs/registry/system-acceptance-2026-12-15.md)
- [Architecture](master-control/docs/architecture/canonical-architecture-2026-12-15.md)
- [Recovered code objects](recovered-source/)
- [Legacy governance evidence](master-control/legacy-20261212/)

## Current consolidation checkpoint

14 main control files physically imported and independently Git blob verified 14/14. Fourteen additional legacy governance documents imported; four legacy branch paths (workflow, connectivity document, directory implementation, registry checker) remain to be reviewed separately. Six service assurance/WHIE files imported and verified 6/6; six Vercel source objects previously recovered. Archived objects use inert .source names to avoid accidental runtime execution. No new deployment/project.

Other in-house platform main baseline: initial commit ecbe7fe797f582a4f47c7cc1a116ad904942e181 (117 file entries, author WhatsMedi); latest main a745db7d029b6c3f4ba15fbc8734b48214934a12. Clinic-discovery branch e4f84d6beed973fd342f755520189533dfeaef9f: 77 commits ahead of main, changed paths require source/provenance/semantic review. Service assurance and WHIE branches recovered above. Main and clinic source trees not yet imported in full. Original control repository retained for history and unreviewed files. No retirement authorized by this checkpoint.

Latest tested application head 69e508cbdfac31c7eac7aa10f0f8c7deffbf2bed: CI run 49576476390 SUCCESS. Subsequent evidence imports require CI verification at new head. Offline success does not establish live capability.

## Vercel

Existing canonical project: whatsmedi-independent-platform (prj_Ckfc9dtFt2kTZdfaNIjCIJXcwxmb), team drsmhealth-2137. Team Git deployment context returns zero linked projects. Connector cannot reconnect an existing unlinked project using create_git_project. Do not create a second project. Connect existing project through Vercel project Git settings, validate GitHub installation authorization, then stage exact accepted commit. No automatic production deployment before all gates.

Target public domain whatsmedi.com: current external GoDaddy nameservers ns31.domaincontrol.com and ns32.domaincontrol.com; DNS not configured for Vercel according to Vercel inspection. Preserve existing A record and other services until tested cutover. No vendor domain or callback changes.

104 non-WACRM deployment records attempted; 97 full manifests, five partial, two unavailable. 990 unique file identifiers among 9909 complete-manifest entries; no complete duplicate manifests. Vercel file-download truncation prevents full byte recovery through current connector. WACRM 13 deployments held separately pending ownership verification; vendor code untouched.

## Acceptance and retirement

No destructive cleanup until founder-owned source recovery and provenance, exact release trace, capability parity, clinical/security/tenant gates, hosted E2E and rollback verification. GitHub connector cannot delete/archive whole repositories; Vercel deletion requires dashboard confirmation. Permission alone cannot supply missing connector capabilities. No claim of a completed monorepo or production endpoint.

## Binding vendor separation — 15 December 2026

The user's explicit exclusion of Parag/7pixs takes precedence over broad consolidation permissions. See [vendor exclusion policy](vendor-exclusion.json). No vendor source, infrastructure, credentials, DNS, repositories or deployment changes are permitted by this consolidation. Unknown provenance is HOLD, not permission to copy or delete. All work stays on the existing in-house canonical integration branch.

In-house platform main recovery: 118 identified paths inspected; 117 copied into inert content-addressed archives, one .npmrc held for sensitive configuration review. Clinic-discovery delta: 60 identified changed paths inspected; 57 recovered, three held (.env.example and two documents containing sensitive/provenance indicators). CI-baseline workflow is byte-identical to the clinic branch workflow; no separate copy needed. Original sources remain unchanged. Added offline Git blob verification to the existing integration CI; a new CI run must prove archive integrity and application tests. Semantic integration, full historical source recovery and hosted acceptance remain pending. See recovered-source/platform-main-01.json through platform-main-09.json and platform-clinic-01.json through platform-clinic-05.json.

## First recovered capability ports

The archived diagnostics Service Assurance projection was adapted to src/whatsmedi/operations/service-assurance.ts with offline Vitest coverage. It computes overdue responses, backlog, verified fulfilment versus acceptance, and proposed improvement signals, fails closed on incomplete/conflicting evidence and rejects cross-tenant input. Old direct OpenAI narration and obsolete Health OS imports are deliberately not enabled. A current authorised event adapter, reporting UI and hosted evidence integration remain to be implemented. The WHIE structural evidence gate and original 12 synthetic fixtures were ported to tools/whie, with an explicit offline CI step. Its output never authorises deployment. These are isolated tested candidate modules, not claims of live service. Existing default-branch code search returned no exact matches; the target paths were checked absent at the pinned integration head. Further semantic comparison across all existing capabilities remains necessary. Vendor exclusion unchanged.


## GitHub repository and branch retirement register — 16 December 2026

Verified using the WhatsMedi GitHub account; baseline canonical commit [d1a52d2](https://github.com/WhatsMedi/whatsmedi-independent-platform/commit/d1a52d2fc5ac3d1515138b4c931536087fd16a1c).

**CI evidence:** [run 49586684210](https://github.com/WhatsMedi/whatsmedi-independent-platform/actions/runs/49586684210) completed successfully at that exact baseline. Recovered source integrity, WHIE structural gate, install, lint, typecheck, WPN controlled onboarding, tests, WPN regression, master website boundary and build all succeeded. This supersedes the pending CI statement above for that baseline only; subsequent commits require fresh CI. Hosted acceptance is still outstanding.

### Repository inventory (8 visible)

| Repository | Disposition |
| --- | --- |
| WhatsMedi/whatsmedi-independent-platform | Sole active founder engineering workspace |
| WhatsMedi/whatsmedi-platform | Historical source; keep until held paths and capability parity are resolved |
| WhatsMedi/whatsmedi | Historical governance; keep until legacy branch review and preservation |
| WhatsMedi/WhatsMediGPT-7pixs | EXCLUDED — untouched |
| WhatsMedi/WhatsMediGPT-API-7pixs | EXCLUDED — untouched |
| WhatsMedi/WhatsMediGPT-AI-API-7pixs | EXCLUDED — untouched |
| WhatsMedi/WhatsMediGPT-APP-7pixs | EXCLUDED — untouched |
| WhatsMediHQ/wacrm | Included — source recovery and retirement candidate |

### Branch reconciliation (19 visible)

Canonical working branch: `consolidation/canonical-integration-20261215`. The default branch `codex/independent-preview` is 216 commits behind the verified baseline, with zero unique commits. Do not change default or production branch until release gates and deployment mapping have been verified.

| Branch | Unique commits ahead of canonical | Behind canonical | Disposition |
| --- | ---: | ---: | --- |
| backup/pre-consolidation-20261108-aa631bf | 0 | 241 | Preserve rollback reference |
| codex/canonical-beta-merge | 0 | 229 | Retirement candidate |
| codex/consolidate-recovered-work-20261108 | 0 | 232 | Retirement candidate |
| codex/final-seeker-experience-20261116 | 0 | 205 | Retirement candidate; PR review |
| codex/independent-preview | 0 | 216 | Current default; release transition required |
| codex/integrate-canonical-preview | 0 | 245 | Retirement candidate |
| codex/launch-forms-language-20261111 | 0 | 215 | Retirement candidate; PR review |
| codex/reconcile-local-remote-final | 0 | 242 | Retirement candidate |
| codex/seeker-growth-dashboard | 0 | 213 | Retirement candidate; PR review |
| codex/whatsmedi-web-live-p0-1b | 0 | 244 | Retirement candidate; deployment mapping |
| codex/wpn-sprint02-foundation | 0 | 65 | Retirement candidate; PR review |
| codex/wpn-v83-website-integration | 0 | 205 | Retirement candidate; PR review |
| feat/quickstart-benchmark-20261115 | 0 | 213 | Retirement candidate; PR review |
| dependabot/npm_and_yarn/dev-dependencies-7a8468fe8a | 1 | 216 | Reconcile dependency changes |
| dependabot/npm_and_yarn/lucide-react-1.63.0 | 1 | 328 | Reconcile dependency changes |
| dependabot/npm_and_yarn/next-intl-4.14.9 | 1 | 328 | Reconcile dependency changes |
| dependabot/npm_and_yarn/redis-6.3.0 | 1 | 328 | Reconcile dependency changes |
| dependabot/npm_and_yarn/supabase-0f67fd58a4 | 1 | 216 | Reconcile dependency changes |

Ancestry establishes commit retention, not current file or behavior parity. Prior feature branches must be checked for reverted or superseded changes, open PR references and deployment dependencies before removal. Preserve rollback reference. No branch deletion performed.

### Pull request disposition

Existing feature drafts #8 (108 request templates/languages), #10 (Quick Start), #11 (seeker homepage), #12 (seeker growth dashboard), #13 (WPN Sprint 02), #15 (WPN V8.3): reconcile exact changed paths and functional acceptance against canonical; do not merge independently or close without evidence. Existing Dependabot PRs #1, #3, #4, #5, #6: review current lockfile and compatibility; never blindly merge outdated dependency changes. No new parallel feature branches. Use one canonical release review for the eventual default-branch promotion, with no automatic merge.

### Retirement gates

1. Complete historical recovery and sensitive/provenance holds; record hashes and explicit dispositions.
2. Reconcile feature PRs and surviving runtime capabilities; preserve legal/vendor isolation and original history.
3. Verify CI at release candidate, hosted E2E, clinical safety, tenant isolation, secrets, domain and rollback.
4. Change default branch only after confirming deployment implications and review; retire old feature branches and archive historical in-house repositories only after references and retention are verified.
5. GitHub connector currently exposes no repository archive/delete, branch delete or default-branch settings action. These changes require authorized GitHub settings access; no destructive cleanup or live deployment was performed by this inventory.

## Historical three-to-one scope — superseded by four-to-one instruction below

Only WhatsMedi/whatsmedi, WhatsMedi/whatsmedi-platform and WhatsMedi/whatsmedi-independent-platform are in scope. The last is the sole target. All four 7pixs repositories and WhatsMediHQ/wacrm must remain separate and unchanged. Target: one active in-house repository plus five excluded repositories; two historical originals may be retired only after preservation and dependency checks. No source from WACRM's separate repository was accessed or imported by this operation.

The four outstanding legacy control branch paths have now been copied as inert objects and independently verified against their original Git blob hashes (4/4): [manifest](recovered-source/legacy-control-01.json). This closes the identified 18-path legacy control branch delta preservation (14 previously imported + 4 now). The original workflow and registry checker are historical, not active, because they encode outdated control repository assumptions. The directory helper is a candidate for semantic comparison; connectivity document is dated evidence, not live status. CI verifier extended to cover all four objects. October platform's four held paths, full historical commit preservation, semantic integration and release/retirement gates remain open. No source repository or branch has been deleted, archived or promoted. The existing canonical draft PR #21 remains the single review.

## Binding four-to-one scope — 16 December 2026

Latest owner instruction supersedes the earlier WACRM exclusion. Consolidate WhatsMedi/whatsmedi, WhatsMedi/whatsmedi-platform, WhatsMedi/whatsmedi-independent-platform and WhatsMediHQ/wacrm into the existing canonical repository. Only the four named Parag/7pixs repositories remain separate. Target visible repository count: five, subject to verified retirement. WACRM is included for source and history, not live CRM data, credentials, webhooks, DNS or deployment mutation. Preserve upstream MIT attribution and existing platform improvements; do not overwrite active healthcare/security routes with older versions.

WACRM main pinned commit 404bd6da5dfe38f30cd936a645d0890745650116: 511 blobs; 420 already byte-identical at the same canonical paths, 89 differing versions copied as inert content-addressed archive objects and verified by original Git hash, two environment example files held for sensitive configuration review. No duplicate active app created. [Complete path inventory](recovered-source/wacrm-main-inventory.json); nine batch manifests wacrm-main-01 through wacrm-main-09. CI verifier extended to include these 89 objects. 38 branches inventoried with pinned heads in [branch inventory](recovered-source/wacrm-branches.json); non-main branch ancestry, unique history/source and runtime semantic parity remain pending. Current source snapshot recovery is 509/511; this is not complete integration or authorization to retire the source repo. No vendor code, source repository settings or live deployment modified.

## Original WACRM provenance separation — 16 December 2026

Owner requests original fork and all subsequently authored WhatsMedi development be separated within the same canonical repository. The original baseline is the public ArnasDon/wacrm commit 80c3f9a1aecdaf21b98311f230fdaaaec7d85f7d, dated 13 September 2026, verified as the direct parent of the first WhatsMedi main change 8e83018c8ffffdca14e9d6eca5fddfa242975a42. It has exactly 503 tracked blobs. Original 502 files physically preserved in [wacrm-original](source-separation/wacrm-original/) using exact inert .source blobs; one MCP .env.example is held for possible credential review. The other original example environment template passed placeholder screening and is preserved inert. No executable config or live credential change.

WACRM main: 511 files, 497 unchanged, six modified, eight added, zero removed. All 14 changed/new files physically separated and hash-verified in [WhatsMedi development/main](source-separation/whatsmedi-development/main/). All 38 WACRM branch heads compared against the original baseline; five batch audit manifests and one deduplicated recovery queue in [WhatsMedi development](source-separation/whatsmedi-development/). Largest preserved branch has 2074 files, including 1571 additions and 54 modified baseline paths. 695 distinct historical versions absent at the pinned canonical comparison; 12 recovered and verified, 179 logs held (not source), one sensitive path held, 503 other versions pending provenance and source recovery. Branch differences are candidates, not proof of original authorship; review upstream and vendor provenance and duplicates. The 12 recovered files are archival, not enabled runtime. CI checker extended to verify frozen original, main delta and recovered historical objects. Active application structure, original WACRM repository and four 7pixs repositories remain untouched. Source separation is distinct from a dependency-aware runtime refactor; do not retire source originals until full parity and release gates pass.

## Historical recovery and active source classification — 16 December 2026 (next checkpoint)

Prior separation commit 1b391f04d356b4c20670b8d4c8fdf918c6d0f556 passed [CI 49711734702](https://github.com/WhatsMedi/whatsmedi-independent-platform/actions/runs/49711734702), including source-integrity, lint, typecheck, tests and build. Five new batches (02–06) recovered 60 additional distinct historical TypeScript/TSX source versions and verified the original Git blob hashes. Queue of 695: 72 recovered, 179 logs quarantined, 1 sensitive path held, 443 other candidates pending. Recovery does not establish semantic equivalence or original authorship. No runtime routes, credentials, databases or deployment modified.

The pinned canonical tree 2940ca5eaa098de82f7bd8023b69308afe009fc6 is now indexed against the 503-file upstream WACRM baseline: 2,467 tracked files outside consolidation evidence, comprising 422 byte-identical upstream files, 80 modified upstream paths, and 1,965 additional non-upstream-path candidates. One original sensitive config path is absent. Of the additional candidates, 512 already live under src/whatsmedi, 320 under apps, 156 under src/app, 104 under supabase and 742 in documentation. Eight path/blob index shards and a [master source index](source-separation/whatsmedi-development/canonical-source-index.json) preserve the mapping. Counts include documentation, assets and configuration, not just executable code. This is a classification, not a physical runtime relocation. No new duplicate active app. Continue missing-version recovery, confirm source ownership and dependency boundaries, then stage testable module moves. Parag/7pixs remains excluded.

## Historical recovery closure — 16 December 2026

All 515 eligible unique historical versions from the audited 38 WACRM branch-head snapshots are recovered into inert content-addressed objects and verified against the Git source blob SHA: 502 text/code/configuration versions and 13 screenshot evidence versions (11 public, two visually reviewed private synthetic workspace screenshots with no visible PHI). 179 logs and one sensitive path remain deliberately excluded; their original source references remain recorded. No ordinary recovery candidate is pending. This is branch-head snapshot coverage, not all intermediate Git history or a full functional integration. Original upstream baseline remains 502/503 preserved with one environment example held; 14/14 main modifications are isolated. No active code or vendor repository changed by this recovery. Do not retire any source repository until sensitive holds, runtime parity, history and deployment gates are reconciled. The source register supersedes earlier point-in-time progress counts.

## Canonical archive and CI checkpoint — 16 December 2026

Original WACRM exact 503-blob tree is physically preserved at `original-wacrm/` (tree bc4150ba35265f016750a676d0ee26a3e8b633d2). The previously held MCP environment example was reviewed as placeholder-only and recovered by exact hash. TypeScript, ESLint, Prettier, Docker and Vercel exclusions were committed. Latest main snapshots of WhatsMedi/whatsmedi (14 paths) and WhatsMedi/whatsmedi-platform (118 paths) are byte-preserved, with the remaining README and non-secret npm configuration stored as inert evidence. See [parity manifest](../execution/consolidation-20261216/legacy-main-content-parity.json).

At commit 1707cd160fec535d8a5ff54a6f68dd06cf4ef98f, [application CI](https://github.com/WhatsMedi/whatsmedi-independent-platform/actions/runs/49730888804) and [clean migration replay](https://github.com/WhatsMedi/whatsmedi-independent-platform/actions/runs/49730894505) both passed. The verifier now additionally checks the exact physical original tree and all 132 pinned legacy-main blob mappings on every run; this new verifier requires fresh CI.

Historical pharmacy directory helper comparison: archived blob 11945aaaa1dadedbac608d692b3ba585ddf82492 is identical to active src/whatsmedi/pharmacy/directory.ts. Disposition: already present; no duplicate implementation or unnecessary move. No functional gap claimed for this helper alone. Remaining historical semantic integration, hosted acceptance, Vercel Git linkage and retirement gates remain open. Vendor repositories remain excluded.
