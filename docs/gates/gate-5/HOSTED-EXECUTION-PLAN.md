# Gate 5 Hosted Execution & Certification Plan — NOT AUTHORIZED / NOT EXECUTED

**Project:** `tyaittqixrzufrqbppqb` (WhatsMedi Production Supabase, `ap-southeast-1`, Singapore).  
**Preflight Snapshot:** [`docs/gates/gate-5/preflight/`](file:///C:/Users/pc/WhatsMedi/wacrm/docs/gates/gate-5/preflight/) (`current-state.json`, `schema.json`, `history.json`, `inventory.json`, `fingerprints.json`).  
**Predecessor State:** 52 migrations applied, latest `20260927110000_whatsmedi_gate4_operational_execution`.  
**Target Migration:** `20261003120000_whatsmedi_gate5_supply.sql`  
**Target Migration SHA-256:** `FD3F97B36D6068FC278F7BEA6604BB76CAD4345629B640F0AE1CAFBBFEE28A18`  
**Status:** **NOT AUTHORIZED / UNEXECUTED.** Zero hosted mutations have been performed.  
**Gates Baseline:** Gates 1–4 are **CLOSED**; Gate 5 is **IN PROGRESS (OPEN)**; Gates 6–8 are **NOT STARTED (Locked)**.

---

## 1. Migration Specification & Pre-Mutation Verification

Before any mutation is submitted:
1. Verify target project: `tyaittqixrzufrqbppqb`.
2. Inspect schema migrations: exactly 52 versions present; latest is `20260927110000`.
3. Verify target table absence: `select to_regclass('public.whatsmedi_supply_slots')` must return `NULL`.
4. Verify migration file integrity: `(Get-FileHash supabase/migrations/20261003120000_whatsmedi_gate5_supply.sql -Algorithm SHA256).Hash` must match `FD3F97B36D6068FC278F7BEA6604BB76CAD4345629B640F0AE1CAFBBFEE28A18`.
5. Verify `docs/gates/gate-5/migration-plan.json` matches project reference, version, and exact SHA-256.

### Proposed Additive Schema Scope
* **Column Additions (Non-Destructive):**
  * `public.whatsmedi_providers`: `participation_status` ('inactive'/'active'), `participation_reference`, `verification_reference`, `verification_actor` (FK `auth.users`), `verification_expires_at`.
  * `public.whatsmedi_services`: `capability_code`, `delivery_mode` ('clinic'/'remote'), `location_code`, `duration_minutes`.
* **New Relational Tables:**
  * `public.whatsmedi_supply_slots`: Persists service slots with timezone, capacity (> 0), version, and state ('open'/'closed').
  * `public.whatsmedi_marketplace_offerings`: Pricing terms, currency, versioning, tied to canonical service.
  * `public.whatsmedi_marketplace_matches`: Scoped match binding seeker person, offering, slot version, provenance, and expiry.
  * `public.whatsmedi_provider_requests`: Provider-owned lifecycle tracking execution ID, appointment ID, match, slot, and provider state (`reserved` → `accepted` / `rejected` / `cancelled` / `failed` → `completed`).
* **Security & Authorization RPCs:**
  * `public.whatsmedi_supply_authority(uuid)`: Validates active provider, third-party verification, active clinic, and service attributes under share locks.
  * `public.whatsmedi_supply_owner(uuid, uuid, uuid)`: Verifies actor is the bound provider user and account operator; prevents non-provider account staff impersonation.
  * `public.whatsmedi_supply_consent(uuid, uuid)`: Enforces active patient booking authorization at matching, execution, and read boundaries.
  * `public.whatsmedi_supply_manage(uuid, uuid, text, text, jsonb)`: Idempotent provider management commands (`participate`, `capability`, `offering`, `slot`, `verify`).
  * `public.whatsmedi_marketplace_match(uuid, uuid, uuid, jsonb)`: Evaluates matching supply with terms, verification, and unexpired availability.
  * `public.whatsmedi_provider_inbox(uuid, uuid, uuid)`: Retrieves requests strictly scoped to caller's canonical provider ID.
  * `public.whatsmedi_provider_decide(uuid, uuid, uuid, text, integer, text, text)`: Atomic state transitions with mandatory evidence string.
  * `public.whatsmedi_gate5_context(uuid, uuid, uuid)`: Scoped context reconstruction for downstream runtime orchestration.
* **Row-Level Security & Privilege Grants:**
  * Enable RLS on all 4 new tables (`whatsmedi_supply_slots`, `whatsmedi_marketplace_offerings`, `whatsmedi_marketplace_matches`, `whatsmedi_provider_requests`).
  * Revoke all direct table privileges from `anon` and `authenticated`.
  * Explicit `service_role` grants only; access mediated exclusively through security definer RPCs or backend application authorization.

---

## 2. Rollback & Recovery Strategy

* **Transactional DDL:** The migration is wrapped in an explicit `BEGIN ... COMMIT` block. If any statement encounters an error, PostgreSQL automatically aborts the transaction, leaving no partial schema changes.
* **Network / Timeout Ambiguity Rule:**
  * Never blindly retry a timed-out mutation request.
  * On any ambiguous HTTP response, query `supabase_migrations.schema_migrations` and `to_regclass('public.whatsmedi_supply_slots')` read-only.
  * If the migration registered, proceed to read-back verification. If not, inspect logs before any re-attempt.
* **Non-Destructive Architecture:** Existing Gate 1–4 tables, columns, constraints, RLS policies, and functions are preserved unchanged. No drop, truncate, or destructive column alteration is permitted.

---

## 3. Synthetic Actor & Fixture Lifecycle

Run label: `gate5-synth-20261003`. Fixtures are created strictly in memory using synthetic credentials:

1. **Synthetic Actors (3 Accounts / Auth Users):**
   * **Actor A (Provider Owner):** `gate5-synth-provider@example.invalid`, fictional phone `+12025550201`, Account A (`owner`). Owns the canonical provider.
   * **Actor B (Independent Reviewer):** `gate5-synth-reviewer@example.invalid`, fictional phone `+12025550202`, Account A (`admin`). Performs independent professional verification (no self-verification).
   * **Actor C (External Seeker / Tenant B):** `gate5-synth-outsider@example.invalid`, fictional phone `+12025550203`, Account B (`owner`). Tests cross-account request scoping and proves denial of general seeker data.
2. **Fixture Generation & Tracking:**
   * Auth users provisioned via Supabase Admin API (`POST /auth/v1/admin/users`) with random disposable passwords.
   * Server-generated UUIDs recorded in a run manifest before any dependent writes.
   * Provider/organisation/clinic/service names prefixed with `SYNTHETIC gate5-20261003`.
   * Inert WhatsApp channel ID `gate5-synth-channel` bound to Account A.
   * Ephemeral HMAC secret generated in memory for signed envelope simulation; real secrets untouched.
3. **Execution Volume Bounds:**
   * Maximum 30 synthetic WhatsApp messages.
   * Maximum 15 Gate 5 execution/matching requests.
   * Zero real SMS, WhatsApp, or email deliveries.

---

## 4. Reuse of Existing Gate 1–4 Contracts

Gate 5 strictly reuses and builds upon the sealed operational contracts established in Gates 1–4:

1. **Identity & Authorization (Gate 1–2):** Reuses `authorizeAccountAccess`, `whatsmedi_person_authorizations`, `profiles`, and `whatsmedi_require_operator`. No bypass of application RBAC.
2. **Deterministic Agent Runtime & Intelligence (Gate 1 & 4):** Reuses `createGate4ProductionRuntime` / `createGate5Runtime`, the canonical appointment agent (`appointmentAgent`), and the capability gate.
3. **Action Catalog & Orchestration (Gate 2 & 4):** Reuses the catalog definition for `appointment.create`, `ActionOrchestrator`, and `ActionExecutor`.
4. **Durable Claim & CRM Execution (Gate 2 & 4):** The adapter boundary creates the durable execution record in `whatsmedi_action_executions` before mutation, ensuring exactly-once execution.
5. **Patient 360 & Health Orbit Events (Gate 3 & 4):** Writes longitudinal operational events into `whatsmedi_health_events` with `provider_entered` provenance, and reconstructs Patient 360 via `patient360WithHealthOS`.
6. **WhatsMedi Next Evaluation (Gate 4):** Integrates post-decision feedback into `readGate5NextLoop` to derive fresh Next proposals.

---

## 5. Executable Gate 5 Certification Plan — 7 Workflow Stages

```mermaid
flowchart TD
  S1["Stage 1: Availability & Eligibility"] --> S2["Stage 2: Selection & Matching"]
  S2 --> S3["Stage 3: Transaction & Coordination"]
  S3 --> S4["Stage 4: Authoritative Persistence"]
  S4 --> S5["Stage 5: Independent Authenticated Read-Back"]
  S5 --> S6["Stage 6: Outcome / Result"]
  S6 --> S7["Stage 7: Health Orbit Update & Next Re-evaluation"]
```

### Stage 1: Availability & Eligibility
* **CareNetwork Supply Persisted:** Active provider with `participation_status = 'active'`, third-party admin `verification_reference`, active clinic, active service with delivery mode (`clinic` / `remote`), and active slot with positive `capacity`.
* **Eligibility Boundaries:** Slot must be in `state = 'open'`, `starts_at > now()`, with active capacity. Matching validates exact capability code and delivery mode.

### Stage 2: Selection & Matching
* **Marketplace Match Generation:** Evaluates requirement against persisted offerings. Returns `MarketplaceMatch` containing offering terms, price, slot ID, slot version, provenance, and match expiration TTL (e.g. 5 minutes).
* **Consent Requirement:** Enforces active booking authorization for patient (`actor_type = 'patient'`, `purpose = 'appointment_booking'`).
* **Non-Commitment:** A marketplace match is explicitly non-binding and does NOT constitute booking consent or slot reservation.

### Stage 3: Transaction & Coordination
* **Signed Inbound Coordination:** Inbound WhatsApp webhook payload (`/health supply.appointment`) signed with HMAC-SHA256, carrying `matchId`, `providerId`, `serviceId`, `scheduledAt`, and `idempotencyKey`.
* **Governed Orchestrator Invocation:** Evaluates Next candidate, validates patient consent, obtains durable execution claim, and calls `Gate5AppointmentAdapter`.

### Stage 4: Authoritative Persistence
* **Slot Allocation Lock:** Under `FOR UPDATE` row lock on `whatsmedi_supply_slots`, counts active reservations against `capacity`.
* **Atomic Dual Write:** Atomically writes `whatsmedi_appointments` (booking status `pending`) and `whatsmedi_provider_requests` (`state = 'reserved'`, with `reservation_expires_at`).
* **Audit & Ledger:** Action execution ledger marked `completed` with immutable result summary.

### Stage 5: Independent Authenticated Read-Back
* **Separate Authenticated Process:** Independent child process authenticating as Provider Owner (Actor A) queries `whatsmedi_provider_inbox`.
* **Verification:** Confirms `requestId` matches the execution ID, `state = 'reserved'`, slot details and correlation ID are intact.

### Stage 6: Outcome & Result Lifecycle
* **Provider Decision Flow:**
  * **Acceptance:** Provider submits `state = 'accepted'` with key and version. Updates request state and confirms booking.
  * **Rejection / Cancellation:** Provider submits `state = 'rejected'` or `cancelled`. Atomically releases capacity on the slot.
  * **Completion:** Provider submits `state = 'completed'`. Strictly requires a non-empty `evidence` reference string.
* **Attributable Provider Evidence:** Provider completion is recorded as attributable provider documentation; it does NOT constitute automated independent clinical certification.

### Stage 7: Health Orbit Update & Next Re-evaluation
* **Health Orbit Event:** Appends an immutable `whatsmedi_health_events` row with `event_type = 'provider_operational_state'` and `provenance = 'provider_entered'`.
* **Next Best Action Loop (`readGate5NextLoop`):**
  * `accepted` → proposes `prepare_for_appointment`.
  * `rejected` / `cancelled` → proposes `seek_alternative_supply`.
  * `completed` → proposes `review_provider_report`.
* **Non-Recursive Execution:** Next recommendations have `executionAuthorized: false` and do not trigger autonomous side-effects.

---

## 6. Comprehensive Negative & Boundary Evidence

The certification harness explicitly executes and asserts negative test cases for all boundary failure modes:

| Failure Mode | Injected Condition | Expected Assertion / Behavior |
|---|---|---|
| **Unauthorized Access** | Direct unauthenticated call or `anon` role to `whatsmedi_supply_manage` or `whatsmedi_provider_decide` | Rejected with `42501` (permission denied / service boundary required). |
| **Self-Verification Denial** | Provider attempts to call `verify` operation on their own provider ID | Rejected with SQL exception (`p.verification_actor <> p.user_id`). |
| **Account Staff Impersonation** | Admin/agent who is not the assigned provider user attempts provider decision | Rejected with `Assigned provider ownership required` (`42501`). |
| **Cross-Tenant Access** | Actor from Account B queries `whatsmedi_provider_inbox` for Account A's provider | Empty result or permission denial; zero access to external tenant requests. |
| **Cross-Tenant Seeker Leakage** | Provider attempts to query Health OS / longitudinal patient data for seeker | Strictly denied; provider access is bounded to the assigned request ID only. |
| **Inactive Provider** | Provider `active = false` or `participation_status = 'inactive'` | Excluded from `whatsmedi_marketplace_match` results. |
| **Unverified Provider** | Provider `professional_verification = 'not_verified'` or verification expired | Excluded from `whatsmedi_marketplace_match` results. |
| **Inactive Service / Closed Slot** | Service `active = false` or slot `state = 'closed'` | Excluded from marketplace matches. |
| **Invalid / Revoked Consent** | Patient revokes `appointment_booking` consent before match or execution | Matching throws consent error; execution rejects with status `rejected`. |
| **Stale Slot Availability** | Slot version incremented (rescheduled) between match and execution | Execution rejects with status `rejected`; slot capacity not consumed. |
| **Expired Match TTL** | Match TTL expired (`now() > expires_at`) | Execution rejects with status `rejected`; no provider request created. |
| **Duplicate / Replay Request** | Exact re-submission of identical signed payload and idempotency key | Exactly-once execution; returns existing result without duplicate rows. |
| **Capacity Contention (Oversell)** | Two concurrent requests for a slot with `capacity = 1` | Exactly one succeeds (`completed`/`reserved`); second fails (`failed`); capacity never exceeded. |
| **Downstream Execution Failure** | Injected failure during provider request creation | Transaction aborts; no orphan `whatsmedi_appointments` row created. |
| **No False-Success Persistence** | Downstream failure or rejection | Execution recorded as `failed`/`rejected`; no success record persisted. |
| **Missing Completion Evidence** | Provider submits `completed` with empty evidence string | Rejected with validation exception (`evidence required`). |
| **Expired Reservation Decision** | Provider attempts to accept a request whose reservation has expired | Rejected with `Reservation expired`; slot capacity freed. |
| **Immutable Terminal History** | Attempt to `UPDATE` or `DELETE` terminal execution or health event rows | Rejected by PostgreSQL immutability triggers. |

---

## 7. Explicit Separation: Synthetic vs Genuine Healthcare Supply

> [!CAUTION]
> **Strict Boundary Enforcement:** Controlled synthetic test passes must NEVER be mislabeled as genuine healthcare supply or real-world clinical delivery.

### Part A: Controlled Synthetic Hosted Certification (Scope of Gate 5 Software Verification)
* **What It Proves:**
  * The software contracts, database schema, security-definer RPCs, slot locking mechanisms, marketplace matching algorithms, and provider UI/API surfaces function correctly under local and hosted database execution.
  * Concurrency, idempotency, role-based isolation, consent verification, and error-handling behave as designed.
* **Fixture Nature:** Uses synthetic Auth users, fictional phone numbers, test clinic identifiers, and in-memory test secrets.
* **Outcome Status:** A persisted CRM appointment request in `reserved` or `accepted` state is a **controlled synthetic booking**, not a real clinical appointment.

### Part B: Genuine Healthcare Supply / Provider Certification (Prerequisites for Real Deployment)
* **What Would Be Required for Genuine Healthcare Supply Certification:**
  1. **Legal & Institutional Accreditation:** Onboarding of an active, legally licensed healthcare provider or institution with verified medical registry credentials (e.g. National Medical Commission / state medical council registration in India).
  2. **Independent Professional Credentialing:** Documented, independent credential verification by an authorized medical review board or compliance officer, not an automated or test admin account.
  3. **Genuine Practice Facility / Telehealth Service:** Verifiable physical clinic registration or compliant telemedicine platform integration under applicable Telemedicine Practice Guidelines.
  4. **Real Operational Availability:** Live schedule synchronization with real provider calendars or hospital management systems (HMIS), where booking an appointment commits real provider time.
  5. **Attributable Clinical Delivery & Fulfillment:** Evidence of actual patient consultation delivery (e.g. signed clinical consultation summary, verified e-prescription, or diagnostic referral).
  6. **Clinical Safety & Governance:** Institutional review board (IRB) or clinical safety oversight confirming compliance with patient safety protocols, privacy laws (DPDP Act / HIPAA), and medical record retention mandates.
* **Gate 5 Progress Status:** Per `docs/gates/gate-5/PROGRESS.json`, both `genuineHealthcareSupplyProven` and `genuineHealthcareFulfilmentProven` remain explicitly **`false`**.

---

## 8. Cleanup & Post-Certification Verification

Immediately following test execution, the cleanup harness executes:
1. **Purge Disposable Resources:** Remove test WhatsApp messages and inert channel configuration.
2. **Retire Fixtures:** Revoke synthetic patient consents; set synthetic provider and service to inactive.
3. **Deactivate Synthetic Actors:** Ban all 3 Auth users, rotate passwords to random junk, set profile roles to `viewer`, and verify 0 active sessions and 0 refresh tokens.
4. **Preserve Immutable Rows:** Terminal action executions and audit events remain for ledger verification.
5. **Fingerprint Verification:** Compare pre-run and post-cleanup SHA-256 fingerprints across all 77 unrelated public database tables to verify zero data pollution.

---

## 9. Contradiction & Risk Inspection

1. **Gate 1–4 Integrity:** Gates 1–4 closure artifacts and hashes are untouched and protected. No predecessor migrations are modified or replayed.
2. **`apply-migration.ps1` Dependency:** Now verified against [`docs/gates/gate-5/migration-plan.json`](file:///C:/Users/pc/WhatsMedi/wacrm/docs/gates/gate-5/migration-plan.json). The SHA-256 hash `FD3F97B36D6068FC278F7BEA6604BB76CAD4345629B640F0AE1CAFBBFEE28A18` matches the migration file byte-for-byte.
3. **Vitest Multi-File Timeout Mitigation:** When running full offline regressions, tests must be scoped to exclude hosted suites (`test-scope.json`), and individual suites should be executed with appropriate timeout configurations to prevent false timeout alerts.

---

## 10. Summary for Authorization Request

* **Files to be Created / Modified on Hosted Execution:**
  * Migration executed: `supabase/migrations/20261003120000_whatsmedi_gate5_supply.sql`
  * Execution log generated: `docs/gates/gate-5/migration-execution.json`
* **Exact Project Reference:** `tyaittqixrzufrqbppqb`
* **Exact Migration Version:** `20261003120000`
* **Exact Migration Hash:** `FD3F97B36D6068FC278F7BEA6604BB76CAD4345629B640F0AE1CAFBBFEE28A18`
* **Exact Hosted Mutations Proposed:** Additive execution of `20261003120000_whatsmedi_gate5_supply.sql` creating 4 tables, 8 RPCs, and schema extensions on `whatsmedi_providers` and `whatsmedi_services`.
* **Safety Assessment:** The migration is **SAFE TO AUTHORIZE** when you are ready. It is strictly additive, wrapped in transactional DDL, preserves all 52 predecessor migrations, and enforces security-definer privilege revocation.

> [!IMPORTANT]
> **STOP CONDITION REACHED:** No hosted database mutations have been performed. No scripts have been executed. Awaiting your explicit authorization before proceeding with the hosted migration or certification run.
