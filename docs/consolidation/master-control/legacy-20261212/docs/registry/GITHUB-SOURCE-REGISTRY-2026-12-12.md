# WhatsMedi GitHub Source Registry — 12 December 2026

**Status:** verified connected-account census; not a claim of full audit of every file. **Canonical registry:** `WhatsMedi/whatsmedi`; owner login `WhatsMedi` on GitHub, linked to `whatsmedi@gmail.com`.

## Identity and scope

| Email requested | Connected GitHub profile | Account status | Action required |
| --- | --- | --- | --- |
| `whatsmedi@gmail.com` | `WhatsMedi` | 8 repositories accessible across `WhatsMedi` and `WhatsMediHQ` | Use as consolidation service operator |
| `dr.smhealth@gmail.com` | `drsmhealth-ctrl` | Connected but no installations/repositories returned in current audit | Grant/reconnect selected repository access if independent repos are expected |
| `whatsmediadmin@gmail.com` | No linked GitHub identity exposed | NOT VERIFIED | Account holder must connect GitHub if it has independent source; do not assume zero work |

## Eight connected repositories

| Repository | Default branch | Code state / role | Plan |
| --- | --- | --- | --- |
| [`WhatsMedi/whatsmedi`](https://github.com/WhatsMedi/whatsmedi) | `main` | Initialized registry only; Central registry (newly initialized; app imports pending) | Controlled consolidation destination |
| [`WhatsMedi/whatsmedi-platform`](https://github.com/WhatsMedi/whatsmedi-platform) | `main` | Existing code; Bucket B/C: isolated workflows, synthetic assurance | Extract only reviewed modules / retain history |
| [`WhatsMedi/whatsmedi-independent-platform`](https://github.com/WhatsMedi/whatsmedi-independent-platform) | `codex/independent-preview` | Existing code; Bucket B: candidate healthcare OS | Extract only reviewed modules / retain history |
| [`WhatsMedi/WhatsMediGPT-7pixs`](https://github.com/WhatsMedi/WhatsMediGPT-7pixs) | `main` | No application code (size=0); Empty placeholder; never claim engine deployed | No migration until actual source exists |
| [`WhatsMedi/WhatsMediGPT-API-7pixs`](https://github.com/WhatsMedi/WhatsMediGPT-API-7pixs) | `main` | No application code (size=0); Empty placeholder; never claim engine deployed | No migration until actual source exists |
| [`WhatsMedi/WhatsMediGPT-AI-API-7pixs`](https://github.com/WhatsMedi/WhatsMediGPT-AI-API-7pixs) | `main` | No application code (size=0); Empty placeholder; never claim engine deployed | No migration until actual source exists |
| [`WhatsMedi/WhatsMediGPT-APP-7pixs`](https://github.com/WhatsMedi/WhatsMediGPT-APP-7pixs) | `main` | No application code (size=0); Empty placeholder; never claim engine deployed | No migration until actual source exists |
| [`WhatsMediHQ/wacrm`](https://github.com/WhatsMediHQ/wacrm) | `main` | Existing code; Bucket A: WhatsApp CRM / provider runtime | Preserve separate runtime; secure API links |

## Critical verified branch anchors (not automatically deployed)

| Repo | Ref | SHA / evidence | Decision |
| --- | --- | --- | --- |
| WhatsMediHQ/wacrm | main | `404bd6da5dfe38f30cd936a645d0890745650116` (24 Oct) | Preserve MFA and WhatsApp credential recovery |
| WhatsMediHQ/wacrm | integration/final-canonical-v2-20261105 | `a8c3235f16dc07a74982a911eaf6c18bc0786cf7` | Draft PR #23; ahead 126, behind 16 vs main |
| WhatsMediHQ/wacrm | codex/canonical-runtime-recovery-20261107 | `e00f0888c40610222c1c2da517aa01f148a89759` | Draft PR #24; +2 commits over canonical V2 |
| WhatsMedi/whatsmedi-independent-platform | codex/independent-preview | `b3f754cf2b` (short prefix; 8 Nov) | Source candidate; existing later PRs require acceptance |
| WhatsMedi/whatsmedi-platform | main | `a745db7d029b6c3f4ba15fbc8734b48214934a12` | Synthetic source; no live transaction implied |

## Non-negotiable preservation / release requirements

1. **Inventory and provenance first.** Capture original owner, repo, ref, blob SHA, licence/dependency obligations before moving any file.
2. A new folder is not a migrated feature. Require build, tests, API binding, required migrations and evidence of runtime behaviour.
3. Do not force WACRM into the main monorepo. It is independently running software; integration contract is sufficient to give providers one user experience.
4. Preserve the 16 main-only WhatsApp/MFA/health changes missing from Canonical V2 before any proposed integration.
5. **No hardcoded secrets, medication orders, patient data or real WhatsApp conversations in Git.**
6. GitHub identity login and Vercel deployment team are distinct; Vercel account team audited: `drsmhealth-2137`.
7. Future transfer of the canonical repository to `WhatsMediHQ` is NOT DONE; verify GitHub org administrative rights, CI/checks and webhooks before initiating.
