# Gate 2 living progress — 2026-09-26

Gate 1: CLOSED, immutable evidence verified by the Control Room hash checks. Gate 2: IN PROGRESS. Gates 3–8: NOT STARTED. No commit.

Evidence labels below distinguish implementation from end-to-end proof. TESTED means the stated boundary passed against local on-disk PostgreSQL/PGlite, using real migrations and production services/routes; it does not mean live Supabase acceptance. No new capability is labelled E2E PROVEN in Batch 2.

| # | Capability | Spine | Current progression | Evidence and remaining boundary |
|---|---|---|---|---|
| 01 | Entry | A | TESTED | Canonical patient entry/CRM/conversation/journey command; live deployment pending |
| 02 | Person | A/B | TESTED | Existing resolver reused; broad update/search lifecycle remains partial |
| 03 | Identity | A/B | E2E PROVEN (Gate 1 scope only) | Immutable Gate 1 evidence; new provider association tested locally |
| 04 | Consent | A | TESTED | Purpose grant, provenance, revocation and denied read/booking; external capture authenticity not certified |
| 05 | Family/caregiver | A | NOT STARTED | No family model promoted; deeper family context belongs to Gate 3 |
| 06 | CRM | A/B | TESTED | Four route auth repairs; canonical tables reused; live schema pending |
| 07 | Patient 360 | A | TESTED | Operational projection and page; no longitudinal health-context claim |
| 08 | Conversation | A | INTEGRATED | Journey links canonical conversation; existing live writer tests use synthetic records and mocked Meta |
| 09 | Need/request | A | TESTED | Durable need linked to person/journey |
| 10 | Journey definition | A | TESTED | Versioned care_request definition foundation |
| 11 | Journey instance | A | TESTED | Durable account/person/contact/owner linkage |
| 12 | Journey stage | A | TESTED | Explicit state model; pipeline remains separate and NOT PROVEN as journey integration |
| 13 | Journey step | A | TESTED | Attributable step per accepted transition |
| 14 | Task | A/B | TESTED | Existing CRM action extended with journey and owner |
| 15 | Domain event | A/B | TESTED | Canonical health events atomically emitted |
| 16 | Journey transition | A | TESTED | Allowed graph, invalid transition denial, success/failure branches |
| 17 | Provider | A/B | TESTED | Canonical person/account/provider association; professional verification remains not_verified |
| 18 | Service | A/B | TESTED | Clinic/provider-scoped service configuration and selection |
| 19 | Appointment | A | TESTED | Existing table, pending booking, replay-safe journey link |
| 20 | Confirmation/state | A | TESTED | Staff-attributed operational results; no external provider confirmation |
| 21 | Communication | A/B | INTEGRATED | Claim/send/persist/result path; no delivered/read claim from a send |
| 22 | Reminder | A | NOT STARTED | No automated reminder capability proven |
| 23 | Follow-up | A | TESTED | Owned scheduled/completed records and explicit consent |
| 24 | Outcome | A | TESTED | Atomic outcome/task state and journey progression |
| 25 | Timeline | A/B | TESTED | Operational events reconstructed after database reopen |
| 26 | Audit | A/B | TESTED | Existing audit sink; actor/correlation, permission decisions and value events |
| 27 | Provider signup | B | IMPLEMENTED | Existing signup plus phone-change OTP UI and server confirmed-mobile check; real SMS setup/delivery not verified |
| 28 | Organisation | B | TESTED | Account-scoped organisation; account ownership remains authoritative |
| 29 | Clinic | B | TESTED | Organisation/clinic/provider membership constraints |
| 30 | Digital Clinic | B | TESTED | Atomic replay-safe provisioning; conflict rollback |
| 31 | CRM activation | B | TESTED | Durable activation, entitlement-sensitive operations |
| 32 | CareDesk activation | B | TESTED | Durable activation plus operational patient workspace foundation |
| 33 | Trial entitlement | B | TESTED | 15-day trial; revoked entitlement blocks new operations; replay cannot reset it |
| 34 | Full E2E | A/B | TESTED (local only) | Live test fails preflight PGRST202; no production E2E claim |
| 35 | Durable read-back | A/B | TESTED | Reopened on-disk PostgreSQL; batch2-durable-readback.json |
| 36 | Regression | A/B | TESTED (not green) | Live-dependent failures remain Gate 2; final counts in BATCH-2-REPORT.md |

## Added WhatsMedi One capabilities

| Capability | Progress | Evidence boundary |
|---|---|---|
| ProviderExperienceContext | TESTED | Identity/org/membership/type/permissions/trial/activation resolution |
| Dynamic Dashboard Composer | TESTED | Seven compositions, role filtering, unavailable capabilities |
| Operational role foundation | TESTED | front_desk/accounts/lab_technician denied clinical access; finance separately gated |
| Secure handoff | TESTED | Hash-only storage, five-minute expiry, actor/account binding, single-use, denial audit |
| Recognised-provider safe summary | TESTED abstraction | Aggregate-only server function; signed WhatsApp handler hookup not claimed |
| Value Event and attribution | TESTED | Staff activity distinct from platform messaging; unsupported revenue attribution rejected |
| Value Ledger | TESTED | Authorised period/trial aggregation; no generated revenue/time savings/engagement claims |
| Capability announcements | TESTED | Provider type, permission, activation, entitlement and availability filtering |
| Provider browser demonstration | IMPLEMENTED | Production component rendered from reopened local SQL, clearly labelled synthetic evidence |

## Current blocker

The three additive Batch 2 migrations are not applied to live Supabase. The signed-in Chrome SQL-editor connection times out; no direct migration credential is configured. A reconnect request is pending. Live preflight returned PGRST202 before creating fixtures. Prepared read-only migration-preflight.sql and migration-readback.sql must bracket application; do not replay or rewrite Gate 1 migration history.

## Evidence

- batch2-focused-tests.log: local persistent SQL, real route/hashed-key boundary and Control Room tests.
- batch2-durable-readback.json: fresh-runtime projection, attribution and trial summary.
- provider-demonstration.html / whatsmedi-one-local-sql.png: local SQL demonstration, not live E2E.
- batch2-live-tests.log: live preflight failure.
- batch2-regression.log / batch2-regression.json: full regression and exact failures.
- batch2-typecheck.log / batch2-build.log: compiler/build checks.

Next slice: restore migration access, inspect live policies/history, apply only the three new migrations, verify read-back, run synthetic live spines and role-negative evidence, then test authenticated browser operation. Gate 2 stays open through that work.
