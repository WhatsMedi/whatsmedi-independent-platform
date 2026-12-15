# WhatsMedi — Single canonical engineering repository

**Authoritative working branch:** consolidation/canonical-integration-20261215.
**Scope:** founder/assistant code from 16 September 2026 onward. Parag/7pixs code, repositories, production server and vendor deployment excluded. Ambiguous ownership stays quarantined. This policy supersedes older documents describing separate control repositories. Source snapshots remain historical evidence, not parallel active implementations.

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
