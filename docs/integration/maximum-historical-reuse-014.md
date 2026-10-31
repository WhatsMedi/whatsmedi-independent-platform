# WhatsMedi historical reuse ledger — 014

Date: 2026-11-01  
Canonical source: `C:\Users\pc\Documents\ChatGPT\WhatsMedi\whatsmedi-independent-platform`

## Source inventory

| Source | Reusable area | Decision |
| --- | --- | --- |
| `whatsmedi-platform-governed-bridge/healthcare/medcaregpt/src` | Governed synthetic evaluator, HMAC/replay contract, admission/ledger/audit/provenance | Reused through the existing authenticated `governed-service` transport; loopback runtime was not copied into the web app. |
| `WhatsMedi/wacrm/release-consolidation-20261011` | Pharmacy/provider workflow history | Not copied: the canonical app already contains the independently owned pharmacy and provider contracts; source retains WACRM runtime identifiers and requires a separate migration review. |
| `whatsmedi-wacrm-ai-workspace` branches/remotes | Health OS, seeker/provider, pharmacy, WhatsApp and identity history | Used for comparison only; no WACRM runtime, database, auth, webhook or SDK was imported. |

## Canonical modules already present

The target already contains reusable independent implementations for MedCareGPT, Health OS, consent/identity, provider activation, pharmacy workflows, model-usage ledger, audit/provenance and recovery. These were validated as existing target modules rather than duplicated from historical repositories.

## Changes in this slice

- `src/whatsmedi/identity/supabase-repository.ts`: route identity resolution through the existing atomic `resolve_whatsmedi_identity` RPC, preserving one-transaction creation, idempotency and mapping provenance.
- `src/whatsmedi/operations/testing/database.ts`: add the missing disposable-fixture membership helper required by the existing provider activation contract tests. This is test-only and does not alter hosted schema.
- Existing protected evaluator transport commits `0d697b6` and `ae46b05` remain the integration boundary; WaPilot changes remain uncommitted and untouched.

## Verification

Native Windows Vitest command:

```text
npx vitest run --config vitest.universal-offline.config.ts [focused MedCareGPT, identity, provider, pharmacy, ledger and governed-service tests]
```

Result: **10 test files, 52 tests passed, exit 0**.

The first run exposed the two defects corrected above. No production database, hosted migration, live model call, WACRM runtime or WhatsApp message was used.

## Remaining integration gates

- A reachable private HTTPS evaluator deployment and server-only delegation credentials are still required for Vercel browser E2E.
- Active WACRM-derived identifiers remain in historical-compatible source paths; zero-WACRM operational independence is not yet proven.
- No Vercel deployment was performed in this slice.
