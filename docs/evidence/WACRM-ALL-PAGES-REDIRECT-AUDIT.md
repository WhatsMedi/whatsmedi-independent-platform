# WhatsMedi WACRM route and dependency audit

Date: 2026-11-01  
Repository: `whatsmedi-independent-platform`  
Branch: `codex/independent-preview`

## Scope and method

The audit searched the 50 Next.js page modules and 91 route modules under
`src/app`, plus middleware, layouts, shared components, `public`, package
configuration and runtime adapters. Search terms included WACRM aliases,
legacy Railway origins, `redirect`, `router.push`/`replace`, `window.location`,
rewrites, external `href`s and server `fetch` destinations. Tests and
historical evidence were inspected separately and are not treated as active
runtime navigation.

## Counts

| Category | Before correction | After correction | Meaning |
|---|---:|---:|---|
| A. User-click WACRM navigation | 1 | 0 | Pharmacy request page copy identified the request API as WACRM; it now names the WhatsMedi service. |
| B. Automatic WACRM redirects | 0 | 0 | No runtime `Location`, Next redirect, rewrite, or client navigation to a WACRM origin was found. |
| C. API/runtime requests to a WACRM origin | 0 | 0 | No active URL, host, SDK or fetch destination points to WACRM. |
| D. Shared legacy-named/runtime contracts | 30 source files | 30 source files | Legacy schema/contract identifiers remain in compatibility code; they do not contain an external WACRM destination. They are listed in the CSV and remain a release-risk for full architectural independence. |
| E. Historical docs, evidence, fixtures and test assertions | 202 files | 202 files | Preserved reference material; excluded from public runtime and from the regression scanner. |
| F. False positives | 0 | 0 | Every reported source match is either a compatibility identifier, an intentional rejection guard, or historical/test evidence. |

## Effective affected routes

The deduplicated user-facing route count before correction was **1**:
`/pharmacy` (the rendered `SeekerPharmacyRequest` component). It did not
navigate to WACRM; the defect was misleading copy. After correction, the
effective user-facing WACRM route count is **0**.

The authenticated provider handoff (`/provider/handoff`) is protected by the
server-side destination guard in `src/whatsmedi/provider-experience/service.ts`:
it accepts only same-origin relative paths and rejects WACRM strings. It does
not redirect to an external origin.

## Runtime findings

The remaining 30-file match set is a compatibility boundary, not proof of a
live WACRM connection. It includes historical database column/RPC names,
internal webhook header compatibility, identity adapter names, and the
independent-runtime environment deny-list. The independent runtime now fails
closed in middleware when `WACRM_BASE_URL`, `WACRM_API_KEY`, or
`WHATSMEDI_WACRM_ORIGIN` is configured. A static regression command is included
as `npm run test:independence`; it scans 791 non-test source files and fails on
external WACRM URLs, legacy hosts, or import/path destinations.

## Evidence and limitations

- Page modules: 50; API route modules: 91.
- `npm run test:independence`: PASS (791 files checked, tests/fixtures excluded).
- No deployment or external browser network crawl was performed in this audit;
  the local evidence is source-level. Protected preview verification remains
  required before release.
- Full zero-WACRM architectural independence is **not yet claimable** while
  the 30 legacy-named compatibility contracts remain in active source. They
  must be migrated behind WhatsMedi-owned identity and messaging contracts in
  a separately reviewed scope.

See `WACRM-ALL-PAGES-REDIRECT-AUDIT.csv` and
`WM-ZERO-WACRM-RUNTIME-AUDIT.json` for machine-readable detail.
