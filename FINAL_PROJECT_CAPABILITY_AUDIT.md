# WhatsMedi Final Project Capability Audit

Canonical project: `whatsmedi-independent-platform`  
Branch: `codex/independent-preview`  
HEAD: `9aa61e782bf41e38e019c4a3219982e358a9582a`

This audit records the current canonical checkout only. Historical/WACRM
repositories were not imported or modified.

| Capability | Status | Evidence / blocker |
|---|---|---|
| Public website routes | PRESENT_AND_CURRENT | Homepage, product, seeker, provider, solutions, explore, resources, trust, about and AI routes exist in `src/app`. |
| Shared website delivery | PRESENT_AND_CURRENT | Next build route inventory includes public routes and static assets; final build is environment-blocked by Docker/space history. |
| Authenticated seeker identity | PRESENT_AND_CURRENT | `requireAuthenticatedSeeker`, active binding resolution, local SSR HTTP proof. |
| Seeker conversation persistence | PRESENT_AND_CURRENT | Conversation/turn migrations and `/api/seeker/turn`; local persistence, provenance and replay proven. |
| MedCareGPT safety | PRESENT_AND_CURRENT | Seeker-turn, router and safety tests passing; recall tests 6/6. |
| Health Vault/report pipeline | PRESENT_AND_CURRENT | Vault, deterministic HbA1c extraction, observation lineage and HealthGraph migrations/tests. |
| Hyperlocal | PRESENT_AND_CURRENT | Greater Noida West, serviceability, 4→6 km mutation, outbox, rematch and HealthMap linkage tests. |
| Gate 5 transaction path | PRESENT_AND_CURRENT | Existing local/PGlite and focused workflow evidence; hosted/pilot execution remains gated. |
| Provider onboarding/verification | PRESENT_AND_CURRENT | Canonical provider activation, credentials, independent review and workspace modules/tests. |
| WhatsApp ingress | PRESENT_AND_CURRENT | Signed webhook, durable receipt/retry and duplicate protection tests. |
| RLS/pilot security | PARTIAL | Existing local advisory reports five pre-existing tables with RLS disabled; no broad remediation applied. |
| Local Supabase runtime | BLOCKED | Docker Linux engine unavailable (`dockerDesktopLinuxEngine` pipe missing). |
| Release candidate | BLOCKED | Large mixed dirty/untracked working tree; no safe isolated deployment set. |
| Vercel deployment | NOT_EXECUTED | Production deployment intentionally not performed. |

## Current validation

- Hyperlocal focused suites: 14/14 PASS.
- Seeker recall tests: 6/6 PASS.
- TypeScript: PASS.
- `git diff --check`: PASS with existing CRLF warnings.

## Required gates before deployment

1. Restore Docker Linux engine and rerun local Supabase-backed checks.
2. Curate a reviewed release candidate from the mixed dirty worktree.
3. Resolve the pre-pilot RLS advisory with explicit policy approval.
4. Obtain separate deployment approval before any Vercel production action.
