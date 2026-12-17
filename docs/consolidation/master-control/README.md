# WhatsMedi™ — Master Source of Truth

> **Status: FOUNDATION / CONSOLIDATION IN PROGRESS.** This repository is the new *control-plane source registry*, not a claim that source code, WhatsApp messages, live services, or data have been migrated.

**GitHub owner:** [WhatsMedi](https://github.com/WhatsMedi) — `whatsmedi@gmail.com` (connected GitHub identity)  
**Canonical repository:** `WhatsMedi/whatsmedi`  
**Future organisation target:** `WhatsMediHQ` only after reviewed repository transfer, permission and webhook verification.  
**Vercel team currently audited:** `drsmhealth-2137`; no deployment changes made.  
**Established:** 12 December 2026.

## Source-of-truth policy

1. One central **system map, decision log, release evidence register** and roadmap lives here.
2. Existing GitHub source repos and all inventoried Vercel projects remain untouched until per-component provenance, secrets and Git-to-deployment parity are verified.
3. Do **not** blindly merge branches or rewrite Git history. Preserve original SHAs and source attributions.
4. WACRM / WhatsApp transport is a governed service boundary, **not** the repository for medical records or prescriptions.
5. No credentials, WhatsApp conversations, patient records, production data, medicine inventory or service secrets go into Git.
6. A Pharmacy public page is **not** legally certified by virtue of being hosted here: UP FSDA shared-hosting interpretation requires written clarification.
7. Healthcare commerce and regulated medicine fulfilment remain pharmacist-controlled and performed by independent licensed pharmacies.
8. **Pharmacy first → Diagnostics second → Doctors, clinics, hospitals third.** This is an implementation order; seeker MVP1 remains a protected release programme.

## Target directory map

```text
whatsmedi/
├── README.md
├── docs/
│   ├── registry/          # Repositories, branches, Vercel and evidence
│   ├── architecture/      # Three buckets, owner contracts, migration rules
│   ├── releases/          # Eight gates, traceable evidence, go/no-go
│   ├── decisions/         # Approved architecture / scope decisions
│   └── compliance/        # Applicable guidance and outstanding approvals
├── apps/
│   ├── ask-whatsmedi/     # Seeker product; migrate after validation
│   ├── public-web/        # Public sites and provider storefronts
│   └── whatsmedi-one/     # Authenticated role-based provider workspace
├── modules/
│   ├── 01-pharmacy/       # First execution vertical
│   ├── 02-diagnostics/    # Second execution vertical
│   └── 03-clinical-care/  # Third execution vertical
├── packages/
│   ├── identity-consent/
│   ├── carenetwork/
│   ├── service-events/
│   └── value-ledger/
├── integrations/
│   ├── whatsapp-crm/
│   ├── payments/
│   ├── logistics/
│   └── provider-systems/
└── tests/gates-1-to-8/
```

**These paths describe an intended structure, not completed working applications.** Create/port modules only with verified provenance and acceptance tests.

## Existing system boundaries

| Bucket | System | Source candidate | Boundary |
| --- | --- | --- | --- |
| A | WACRM | `WhatsMediHQ/wacrm` | WhatsApp communication, inbox and CRM; remains independently operated |
| B | WhatsMedi OS | `WhatsMedi/whatsmedi-independent-platform` + reviewed `WhatsMedi/whatsmedi-platform` | Identity, public websites, provider orchestration, regulated workflow |
| C | MedCareGPT | Existing governed modules in reviewed source trees | Model orchestration and safe assistance; no autonomous dispensing |

## Execution register

- [x] Central repository initialized with a non-destructive architecture charter.
- [ ] Account access census: `dr.smhealth@gmail.com` has no installed repos exposed; `whatsmediadmin@gmail.com` not connected.
- [ ] Complete Git repository and branch lineage inventory.
- [ ] Complete Vercel project registry with exact IDs and deployment parity (inventory captured; parity remains outstanding).
- [ ] Preserve evidence and review 28 open PRs across substantive repositories.
- [ ] Cross-account permissions and future organisation transfer approval.
- [ ] Import verified Pharmacy Website Engine as an isolated, tested change.
- [ ] Achieve G1–G8 approvals, production trace and a real pharmacy pilot.

## Operating rule

Every feature must have: **source repo/path/ref → owning bucket → tests → deployment SHA → permission/consent review → actual outcome evidence**. If any link is absent, mark it `UNVERIFIED` rather than `PASS`.

## Canonical inventory — 15 December 2026

[Machine-readable technology inventory and retention decisions](docs/registry/inventory-2026-12-15.json) — 39 Vercel projects, 117 deployment records in the audit window, 8 accessible GitHub repositories. This dated inventory supersedes the earlier 36-project count. Current product code remains in its existing repositories pending lineage and acceptance review.

**Canonical operating model:** this repository is the single control index; the independent platform is the core source candidate, WACRM remains an isolated communications service, and the original public site remains protected. All new product work must be mapped to one approved module, branch, environment and evidence record. No new version-named Vercel projects as a substitute for branches/releases. No deletion until the inventory's retention gates pass.

[Phase 2 — historical cleanup and branch census](docs/registry/cleanup-evidence-2026-12-15.md) — exact duplicate identified, legacy build history checked, 63 branches inventoried. Deletion gates remain in force.

[Canonical architecture and actual integration status](docs/architecture/canonical-architecture-2026-12-15.md) — approved logical structure; eight source branches reconciled into isolated application candidate, release gates pending.

## Current authoritative system acceptance register

[Single public endpoint, capability truth matrix, inventory links and acceptance gates](docs/registry/system-acceptance-2026-12-15.md). Target: `https://whatsmedi.com/`. Current production acceptance: NO-GO; no DNS or service cutover. This register supersedes older status summaries without deleting their historical evidence.
