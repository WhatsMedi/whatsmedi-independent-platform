# Vercel cutover audit — 2026-12-16

## Observed state
- Canonical repository: WhatsMedi/whatsmedi-independent-platform; default branch codex/independent-preview.
- Observed recovered-source merge: b3f754cf2beff4ed0371b5386d8d71ed287f3673.
- Vercel account search returned 37 WhatsMedi-named projects.
- Canonical Vercel project: whatsmedi-independent-platform (prj_Ckfc9dtFt2kTZdfaNIjCIJXcwxmb).
- Latest three returned deployments are READY, but target and Git metadata do not establish production or source equivalence.
- Query filtered by recovered-source merge SHA returned zero deployments. Git linkage is not confirmed by available project details.
- Domain inventory is partial: nine projects verified, remaining 28 not individually verified in this pass.

| Project | Observed domain | Proposed disposition |
|---|---|---|
| whatsmedi-independent-platform | whatsmedi-independent-platform.vercel.app | Canonical candidate |
| whatsmedi-home-public-review | whatsmedi-home-public-review.vercel.app | Preserve and reconcile website |
| whatsmedi-launch | whatsmedi-launch.vercel.app | Recover historical sources |
| whatsmedi-wacrm | whatsmedi-wacrm.vercel.app | Preserve original CRM and separate custom work |
| whatsmedi-pharmacy-ui-v2-review | whatsmedi-pharmacy-ui-v2-review.vercel.app | Reconcile pharmacy UI |
| whatsmedi-pharmacy-brand | whatsmedi-pharmacy-brand.vercel.app | Reconcile approved branding |
| whatsmedi-october-brand-review | whatsmedi-october-brand-review.vercel.app | Preserve historical evidence |
| whatsmedi-seeker-test-dec06 | whatsmedi-seeker-test-dec06.vercel.app | Reconcile seeker experience |
| whatsmedi-healthmap-public | whatsmedi-healthmap-public.vercel.app | Reconcile HealthMap |

## Cutover gates (all pending unless individually evidenced)
1. Inventory all remaining projects, custom domains, external DNS, source, dependencies, and unique assets.
2. Preserve original WACRM license and pinned upstream baseline; isolate WhatsMedi modifications without breaking build/runtime.
3. Do not alter any of the four Seven Picks repositories or associated deployment assets.
4. Establish source-to-build traceability, validate environment configuration without exporting secrets, and stage the exact canonical commit.
5. Verify authenticated stakeholder isolation, public website, pharmacy onboarding, stock, QR, messaging, audit and rollback using non-patient test data.
6. Confirm deployment and database migration evidence and a recoverable rollback before switching domains.
7. Retire obsolete projects only after source and dependency preservation and a verified replacement.

This is an audit record, not a release or approval to delete projects. No hosted migrations, domain transfers, production deployments, or deletions performed. The proposed dispositions require evidence before execution.
