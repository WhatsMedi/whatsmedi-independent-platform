# Canonical Platform Register

## Binding decision

From 8 November 2026, the single canonical WhatsMedi public-platform target is:

`https://whatsmedi-independent-platform-drsmhealth-2137.vercel.app/`

Canonical source is this repository: `WhatsMedi/whatsmedi-independent-platform`, branch `codex/independent-preview`.

All WhatsMedi work created from 16 September 2026 onward, and all future work, must receive a disposition in this register before it is represented in the public platform. The target is one connected platform, not a portfolio of copied folders, ZIP files, or independent public sites.

## Release posture

The canonical public site is a controlled Early Access / beta candidate until a reviewed immutable release candidate has production evidence for every action claimed as live. Preview, synthetic, architecture-only, and local-only work remains valuable source material, but is not public proof of a live healthcare service.

## Source register

| Source | Role | Disposition | Integration rule |
| --- | --- | --- | --- |
| Current canonical repository and branch | Primary implementation | `active_canonical` | Extend here first; preserve its routes, migrations, tests, and deployment map. |
| `WhatsMedi™ Canonical Platform, Product & Operating Architecture` | Product and operating architecture | `supporting` | Map named assets to one platform layer; do not treat every asset as a separate product. |
| `Master Asset Register draft for WhatsMedi` | Asset and IP inventory | `supporting` | Classify each item as active, merged, supporting, superseded, deferred, or blocked. |
| `WhatsMedi™-To 10000 Journeys` | Journey requirements | `supporting` | Implement only evidence-backed journeys and preserve safety boundaries. |
| `WhatsMedi Seeker 10× — Final Target Architecture` | Seeker target architecture | `supporting` | Merge through the existing seeker, identity, consent, Health OS, and continuity modules. |
| `public-review site end-to-end` | Public-surface audit | `supporting` | Keep useful UX; label unconnected workflows truthfully and do not present simulations as operations. |
| Supabase generation comparison | Backend reconciliation evidence | `supporting` | Reconcile migrations and security controls; never overwrite a connected database generation blindly. |
| `WhatsMedi™ — COMPLETE END-TO-END PROGRAMME REPORT` | Programme and proof inventory | `supporting` | Reuse local proof, but require fresh hosted evidence before public claims. |
| `source-by-source master picture` | Historical source map | `supporting` | Preserve unique deltas through explicit merge records. |
| `WhatsMedi Universal E2E Master Checklist` | Acceptance requirements | `supporting` | Use as release checklist; a checkbox is not proof without current evidence. |
| Historical repositories, worktrees, archives, ZIPs, and Vercel deployments | Historical source material | `source_only` | Search, compare, minimally merge, test, and record; no bulk overwrite. |

## Mandatory workflow for every capability

1. Search the canonical repository and this register for the capability.
2. Identify its current implementation, migration, route, contract, tests, and latest evidence.
3. Compare historical sources only for unique missing value.
4. Merge the smallest safe delta into canonical code.
5. Validate relevant unit, integration, build, and hosted checks.
6. Record the final status and evidence here before public release.

## Non-negotiable public controls

- No public healthcare claim without current end-to-end proof.
- No clinical diagnosis, prescribing, dispensing, payment, provider activation, delivery, or WhatsApp automation claim without an operating and authorised system.
- No production promotion without an immutable reviewed release candidate, approved legal/support pages, verified domain, secrets review, and production-domain acceptance checks.
- No private patient, provider, workspace, secret, or credential data in public routes, logs, sitemap, or search indexes.
