# WM-ZERO-WACRM-ISOLATION-001

## Result

Public WACRM navigation and external WACRM destinations are removed from the
effective page surface. The independent runtime now fails closed if legacy
WACRM connection environment variables are injected, and provider handoffs
reject non-relative or WACRM destinations.

This is **not a full zero-dependency release** yet: 30 active compatibility
files still carry legacy schema/contract names (identity mappings, webhook
headers, pharmacy bridge references and evaluator inputs). They contain no
external WACRM URL, but they remain an architectural migration blocker and are
intentionally reported rather than hidden by the scanner.

## Changes in this slice

- Replaced the pharmacy page's WACRM API wording with a WhatsMedi-owned service
  description.
- Added independent-runtime enforcement to `src/middleware.ts`.
- Added `tools/check-zero-wacrm.mjs` and `npm run test:independence`.
- Preserved historical evidence, tests, Gate 5 material and dirty WaPilot work.

## Verification

- 50 page modules and 91 API route modules recounted.
- Zero-WACRM scan: PASS, 791 non-test source files checked.
- No database migration, deployment, production project or WACRM service was
  touched.
- See the companion CSV/JSON artifacts for route-level evidence and counts.

## Required next boundary

Before claiming a release-grade ZERO result, migrate the remaining identity,
webhook and pharmacy compatibility contracts to WhatsMedi-owned names and
schemas with focused authorization tests. That migration must preserve data
compatibility and remain separate from this safe isolation slice.
