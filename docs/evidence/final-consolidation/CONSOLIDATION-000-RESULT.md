# WhatsMedi source consolidation gate

Generated: 2026-11-01

## Scope

This register accounts for the accessible non-WACRM source records already present in `WHATS-MEDI-ALL-SOURCE-INVENTORY.csv`. WACRM repositories, deployments and runtime artifacts are explicitly excluded and were not read or copied.

## Disposition

| Source | Disposition | Evidence |
|---|---|---|
| `whatsmedi-independent-platform` | ALREADY_PRESENT | Canonical Next.js/TypeScript application; current branch `codex/independent-preview`. |
| `whatsmedi-platform-governed-bridge` | REFERENCE_ONLY / ADAPT_REQUIRED | 165 tracked files. Remaining unique modules use local SQLite or `.mjs` fixtures and do not match the canonical Supabase/RLS contracts. No blind copy performed. |
| `WhatsMedi-E2E-20260921-153628` | REFERENCE_ONLY | Historical recovery repository; no verified canonical-compatible delta was identified in this pass. |
| `whatsmedi-platform` (QClinic historical source) | REFERENCE_ONLY | Historical source location; not copied because compatibility and provenance are not yet verified. |
| `qclinic-landing`, `qclinic-landing-sync` | DUPLICATE / REFERENCE_ONLY | Content snapshots; canonical homepage and navigation already exist. |
| `whatsmedi-home-public-review-recovered` | EXCLUDED_WACRM | Contains WACRM-derived workspace paths; not read or copied. |
| `whatsmedi-frozen-delta-recovered`, `whatsmedi-frozen-recovery-kit` | REFERENCE_ONLY | Recovery assets; no verified source delta copied. |
| `whatsmedi-pharmacy-e2e` | REFERENCE_ONLY | Synthetic workflow evidence; no verified canonical-compatible source delta copied. |
| handover and archives | REFERENCE_ONLY / DATA_RESTRICTED | Preserved in place; no secrets, patient records or operational data copied. |

## Safe reuse decision

The governed bridge's unique SQLite implementations (`SqliteModelUsageLedger`, `GovernedProvenanceLedger`, `ProviderActionInbox`, and synthetic repositories) are valuable reference contracts but are not safe direct migrations into the canonical Supabase/RLS runtime. Copying them would create a second persistence architecture and risk bypassing current identity, tenant and consent boundaries. Existing canonical modules remain authoritative.

## Current status (verified 2026-11-02)

- Gate 5 provider tables/RPCs are present in the synthetic development project through the corrected account-safe migrations; no migration was re-applied during this consolidation pass.
- Cross-account provider matching is represented by the canonical account-safe schema and covered by the local Gate 5/provider workflow suite (28/28 tests passed against the localhost-only synthetic guard).
- Canonical branch `codex/independent-preview` is synchronized with GitHub at commit `2a5eb24a680a5f32da13fa02378dde39e7960579`.
- Historical protected-row migration remains blocked: no authorized encrypted source backup/export artifact or approved identity/consent mapping is available.
- Source-side WACRM-linked and sensitive pharmacy/health records remain explicitly excluded.

No production system, WACRM source, source database, deployment or DNS was modified.
