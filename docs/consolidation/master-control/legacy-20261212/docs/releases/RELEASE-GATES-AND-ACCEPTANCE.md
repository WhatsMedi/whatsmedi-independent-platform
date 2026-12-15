# WhatsMedi release evidence — 8-gate acceptance control

**Status at registry bootstrap: NOT CERTIFIED / PHARMACY LIVE PILOT BLOCKED.** The naming below is a cross-reference aid, not a replacement for the governing gate documents in existing repositories.

| Gate | Verification domain | Minimum current-release proof |
| --- | --- | --- |
| G1 | Source/domain contract | Authoritative schema, migration manifest, same-source builds, cross-service compatibility |
| G2 | Identity and consent | Patient switch, wrong tenant, staff roles and purpose limitation denied correctly |
| G3 | Health context | Properly scoped records and consent, no unreviewed clinical inference |
| G4 | AI safety | Clinically appropriate bounded assistance, provenance, escalation and failure mode |
| G5 | Provider supply/actions | Verified provider credentials, eligible pharmacy, versioned consented actions |
| G6 | Security/privacy | Webhook authentication, encryption/secret boundaries, audit, data-rights controls |
| G7 | Hosted production assurance | Exact SHA-to-deployment parity, safe rollout, rollback and observability |
| G8 | Actual controlled Pharmacy pilot | Genuine licensed pharmacy transaction, pharmacist release, fulfilment and verified reconciliation |

Reference sources (not imported): `WhatsMediHQ/wacrm` branch `integration/final-canonical-v2-20261105` includes `docs/gates/gate-8/GATE-8-PHARMACY-PILOT.md` with `FIRST_REAL_PILOT_READY=NO`. Recovery branch notes Preview `launchReady:false` with G2 PARTIAL, G7 BLOCKED and G8 BLOCKED as of 7 November.

## End-to-end Pharmacy evidence chain

`verified pharmacy → approved public URL/QR → valid seeker consent → securely scoped request/prescription → qualified pharmacist review → stock attestation → versioned quote → customer acceptance → lawful pharmacy invoice/payment evidence → pick/pack → dispatch → delivery proof → reconciliation → consented follow-up → audit read-back`

Every stage needs actual `actor`, `tenant`, `time`, `order/ref`, `state`, `evidence` and idempotency handling. **Never invent order completions, payments, pharmacist sign-offs or delivery confirmations.**

## Release freeze policy

- **PASS:** same-environment and same-ref evidence independently checked.
- **PARTIAL:** implementation and/or synthetic results exist, real-world link missing.
- **BLOCKED:** required safety, legality, access or actual fulfilled service evidence missing.
- A failed upstream gate invalidates downstream claims. No fully autonomous release from draft PRs.
- Existing seeker MVP1 is protected; provider growth scope must not overwrite seeker launch safety controls.
