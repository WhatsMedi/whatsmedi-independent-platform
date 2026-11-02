# WhatsMedi single-source-of-truth register

This register records the completed 47-record inventory without changing any
historical workspace. The canonical runtime is this repository only:

`C:\Users\pc\Documents\ChatGPT\WhatsMedi\whatsmedi-independent-platform`

## Disposition

- Inventory records reviewed: **47/47** (source: `C:\Users\pc\Documents\ChatGPT\WhatsMedi\WHATS-MEDI-ALL-SOURCE-INVENTORY.csv`).
- Canonical/represented: retained in the independent app or already covered by its shared contracts.
- Reusable historical source: retained as read-only reference and integrated selectively where compatible.
- WACRM-derived runtime: **excluded**; no runtime, API, auth, database, webhook or deployment connection is permitted.
- External messaging: WaPilot remains a replaceable, fail-closed adapter.
- Historical workspaces and deployments: preserved; retirement is approval-gated and no deletion was performed.

## Direct reconciliation (2026-11-01)

The 47 inventory rows were reconciled against the canonical tracked source and
the existing source-to-target matrix. No eligible non-WACRM source file was
copied blindly over a newer canonical implementation.

| Source class | Rows | Disposition | Evidence |
|---|---:|---|---|
| Canonical independent application | 1 | Already canonical | Current branch and worktree inspected |
| Governed bridge / evaluator | 1 | Represented by existing MedCareGPT, usage, audit and provenance contracts | `src/whatsmedi/medcaregpt`, `src/whatsmedi/ai-gateway`, `src/whatsmedi/workspace-preview` |
| Older WhatsMedi platform | 1 | Reference-only; capabilities already represented or superseded | Existing route/catalog and journey contracts |
| Landing/content variants | 2 | Reference-only / duplicate | Canonical homepage and catalog retained |
| Preservation snapshots and handovers | 14 | Preserved, not executable source | Inventory paths retained externally |
| Archives and bundles | 25 | Preserved for provenance/licence review; no safe unreviewed extraction | Archive rows in the inventory |
| WACRM lineage | 3 | Explicitly excluded from runtime and migration | No copy/import/runtime connection permitted |

The only source-side work appropriate without external credentials is source
reconciliation and contract reuse. Authenticated Supabase persistence,
provider activation and remote publication remain independently blocked by
credential, filesystem-permission or network authorization boundaries.

## Integration rule

The external inventory is the authoritative row-level ledger. The canonical
source-to-target matrix is `docs/evidence/SOURCE_TO_CANONICAL_MIGRATION_MATRIX.csv`.
Together they account for every record while avoiding duplicate websites,
backends or databases. Any future migration must add a row to that matrix,
identify provenance, and pass the independent-boundary check before it is
merged.

## Current verification

- Branch: `codex/independent-preview`
- Current HEAD: `83d8c50b5bcabaad0491a26fef167fd4198b506b`
- Zero-WACRM runtime scan: passed (791 source files; tests/fixtures excluded).
- Historical source remains untouched.
