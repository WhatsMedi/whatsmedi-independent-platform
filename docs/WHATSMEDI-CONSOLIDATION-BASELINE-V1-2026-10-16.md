# WhatsMedi consolidation baseline v1

**Branch:** `consolidation/baseline-v1`  
**Base:** `hq/main` at `80c3f9a1aecdaf21b98311f230fdaaaec7d85f7d`  
**Current source:** `5fabdb879606825ce79a7e53ab77767b26c413ed`  
**Scope:** source consolidation only; no production deployment, hosted database change, Docker/M5 activity, or regulated-commerce activation.

## What this baseline contains

The branch fast-forwards the two previously reviewed, published source-preservation commits:

| Source commit | Canonical responsibility retained |
| --- | --- |
| `a4415b2d7119570cabd5281ad6501fb817d3d788` | Universal provider registry and lifecycle, CareCircle, governed J0–J6 journey contracts, Health OS/MedCareGPT integrations, no-send governed WhatsApp command adapters, restricted pharmacy digital-growth services, and their offline tests. |
| `5fabdb879606825ce79a7e53ab77767b26c413ed` | Exact Master Website source as the independent `apps/master-website/` boundary. It does not replace WACRM's Next.js `src/app` application. |

The protected original WACRM and protected Master Website were not edited. Their Phase 1 recoverable snapshot is `C:\Users\pc\WhatsMedi-Preservation\20261016-architecture-phase1-retry1`, including source manifests, dirty-worktree patches, and the canonical Git bundle.

## Ownership and intentional exclusions

| Area | Baseline decision | Reason |
| --- | --- | --- |
| Master Website | Preserve verbatim under `apps/master-website/` | Keeps the route-aware static site and its fixed dual header separate from the WACRM runtime. |
| Provider activation and credentials | Retain the reviewed universal implementation | Registry-driven categories, private presence, reviewer separation, activation gating, and CareCircle eligibility are one authority. |
| J0–J6 / Health OS / MedCareGPT | Retain the governed contracts and adapters | State changes are policy-first and offline-testable; no clinical fulfilment is claimed. |
| WhatsApp | Retain signed legacy webhook plus governed no-send command adapters | No duplicate external command dispatcher or live Meta sending path was promoted. |
| Pharmacy | Retain restricted digital-growth functionality | Historical order, prescription, payment, fulfilment, and delivery variants were preserved but not promoted because they require separate commerce/compliance acceptance. |
| Original dirty-worktree variants | Preserve, do not auto-copy | 153 paths differed and 229 relevant paths were absent from the baseline comparison. They remain recoverable and require function-by-function reconciliation before promotion. |

## Database and infrastructure boundary

Hosted project metadata was read only for `tyaittqixrzufrqbppqb`. The local migration source contains 66 files; the linked hosted migration listing matched through `20261009121500` and showed later local provider/CareCircle and historical pharmacy migrations as unapplied. No migration, RLS policy, storage policy, Auth record, or hosted data was changed.

There is no independently accepted non-production Supabase environment. M5/Docker remains stopped and NO-GO. Consequently authenticated browser acceptance, private-storage verification, real provider provisioning, and live website-to-WACRM persistence are not claimed by this branch.

## Fresh offline evidence

All commands used fixture-only configuration (`https://pharmacy-local.invalid`, local placeholder keys, and no telemetry) and were run one file at a time after the default parallel Vitest runner left child processes without a result artifact.

| Check | Result |
| --- | --- |
| TypeScript compiler (`node node_modules/typescript/bin/tsc --noEmit`) | Completed with no diagnostics (the npm script wrapper is unavailable in this dependency layout because `node_modules/.bin` is missing). |
| Provider signup + J0 service-request smoke | 20/20 passed, exit 0 |
| J1 seeker-to-provider | 11/11 passed, exit 0 |
| J2 provider referral | 10/10 passed, exit 0 |
| J4 policy execution | 9/9 passed, exit 0 |
| J4 workflow packs | 12/12 passed, exit 0 |
| J6-A closed-loop recovery | 5/5 passed, exit 0 |
| Provider activation | 4/4 passed, exit 0 |
| Provider security lifecycle | 3/3 passed, exit 0 |
| CareCircle membership | 2/2 passed, exit 0 |

The original all-files core runner first recorded 19 assertions passing but 17 suite-start failures caused by an incomplete transient Next.js dependency. Once the dependency resolved, the same runner still showed a process-finalisation defect when multiple files shared a process. The independent single-file runs above are the valid evidence; the aggregate runner needs a bounded runner configuration before it can be used as a release gate.

## CI remediation and verified result

The initial PR checks surfaced three real environment-contract defects: the WACRM lint task included the preserved static site, the provider page constructed JSX inside a `try` block, and the credential migration tried to create Supabase-managed storage objects. They were corrected without changing website content, hosted data, or production policy.

The default test command is now the existing governed offline configuration; `test:all` remains available for a separately provisioned persistent database/storage environment. The disposable PGlite harness now supplies only the private bucket catalog needed to test the credential contract. It does not model storage objects or create public URLs.

At `534fad26b82f75b8813d72b7a0dbbae8cd584c96`, GitHub Actions run 11 passed both:

- **CI:** lint, TypeScript, governed offline tests, and production build.
- **Migrations:** fresh Supabase CLI local stack, complete migration replay, and schema verification.

The CI workflow also runs the two existing Master Website contract scripts so the separate static application boundary is checked with the WACRM branch.

That CI run completed 182 test files passing with one explicitly skipped file, and 1,539 assertions passing with six explicitly skipped assertions. The skipped assertions are intentional boundaries: one Gate 6 proof requires an authorised hosted Supabase environment, and five provider-category examples are withheld because their operational engines do not exist. They are not represented as fulfilment coverage. CI also validated the root application compiler scope after excluding the separately packaged MCP server, whose own dependency install, TypeScript check, and audit were run independently.

## Dependency advisory check

The repository-pinned npm 10.9.9 audit (also used by GitHub Actions) initially reported eight high-severity advisories in development tooling. The application used only the 83-line `shadcn/tailwind.css` stylesheet, not the `shadcn` generator CLI. That stylesheet is now vendored with its MIT provenance and source hash, removing the unused direct generator dependency and reducing the root audit to five high-severity advisories. The remaining chain is entirely `eslint-config-next` → `fast-glob` / `micromatch` / `braces`; npm's offered automatic replacement is an incompatible major downgrade. It remains open for a compatibility-tested Next/ESLint upgrade.

The separately packaged `mcp-server` is no longer an accidental root TypeScript input and is checked with its own lockfile. Its compatible SDK/transitive update (`@modelcontextprotocol/sdk` 1.30.0 → 1.32.1, plus `proxy-addr`, `fast-uri`, and `ip-address`) reduced its audit from one critical, one high, and two moderate advisories to zero. A GitHub notification concerning vulnerabilities on the repository default branch remains a separate `main`-branch review item.

## G1–G8 contribution and current limits

This branch contributes source-level/offline evidence to G1 (identity/authorisation), G2 (tenant and consent boundaries), G5 (governed operations), and G6 (audit/policy adapters). It does **not** close any gate. M5 local network isolation, non-production Supabase migration/storage verification, authenticated browser flows, independent provider credential review, Meta approvals, payment/commercial approval, and production acceptance remain open.

## Rollback

No protected source or infrastructure was changed. To abandon this candidate, delete only the `consolidation/baseline-v1` worktree/branch after preserving its Git commit; do not alter the original WACRM or Master Website. The Phase 1 snapshot above restores the preserved inputs and dirty-worktree patches.
