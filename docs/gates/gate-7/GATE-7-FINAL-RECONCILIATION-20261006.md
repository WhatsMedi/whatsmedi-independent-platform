# Gate 7 Final Parity Reconciliation

Planning and focused catalog comparison only. No production writes, deployment, migration, backup creation or regression rerun. Gate 7 remains OPEN; Gate 8 NOT STARTED.

## Canonical Release Artifact

Start from immutable tracked baseline 909c11762700b05e3824d0d014bf50a2c08fb849 in a future separately assembled candidate. Add only the required hunks/files enumerated below. Preserve the original dirty workspace and all unrelated work. SHOULD_REVERT=0: exclusion from a future candidate is not permission to revert the user workspace.

The webhook is mixed: keep the provider signature/context/handoff changes; separate Gate 4/5 health-workflow additions before the final candidate. Retain B2B assertions and generic webhook replay tests. If scope changes, run the canonical candidate once and report actual counts; do not reuse 155 PASS as certification of a changed tree. Mixed package/login formatting is not a new feature requirement. API scope identifiers ARE required by the existing requireOperator helper, despite session-only integration tests.

All original 60 migration files belong to the canonical reproducible source chain, even those already present/recorded in production. Add a reviewed forward reconciliation artifact when implementation is authorized; do not edit old migrations merely to make production replay pass. Add safe Vitest configs, default production guard, local proof harness, required fixtures/tests and sanitized final evidence to the immutable source archive. Deploy the normal standalone runtime, not the whole source/evidence tree. Do not force-copy Gate 1/2 evidence logs into runtime via the unrelated next.config.ts change.

## Every Tracked Modification

| File | Classification | Reason |
|---|---|---|
| next.config.ts | GENERATED/EVIDENCE_ONLY | Build-control evidence file tracing; preserve deployed baseline config in candidate. |
| package-lock.json | REQUIRED_GATE7_CHANGE | Lock the PGlite development dependency; no runtime dependency upgrade required. |
| package.json | REQUIRED_GATE7_CHANGE | PGlite development dependency needed for Gate 7 fixtures; exclude unrelated dependency churn. |
| src/app/(auth)/login/page.tsx | REQUIRED_GATE7_CHANGE | Allowlisted provider return destination establishes tested login/workspace navigation; exclude formatting-only churn where practical. |
| src/app/api/whatsapp/webhook/route.test.ts | REQUIRED_GATE7_CHANGE | Keep webhook identity/idempotency regression; separate unrelated Gate 4-only new test/mock when its product branch is excluded, never weaken B2B assertions. |
| src/app/api/whatsapp/webhook/route.ts | REQUIRED_GATE7_CHANGE | Signed provider handoff integration and trusted envelope propagation. Mixed file: exclude Gate 4/5 health-workflow import/branch from the B2B-only candidate. |
| src/app/provider/appointments/page.tsx | REQUIRED_GATE7_CHANGE | Authorized provider request inbox/action surface, existing B2B path. |
| src/app/provider/page.tsx | REQUIRED_GATE7_CHANGE | Actual authorized workspace, owner provisioning and value/audit summary instead of static shell. |
| src/app/provider/patients/[personId]/page.tsx | UNRELATED_PRODUCT_CHANGE | Patient360/Health OS integration, not the tested B2B service/handoff path. |
| src/app/provider/patients/page.tsx | UNRELATED_PRODUCT_CHANGE | Patient journey UI feature changes, not needed for minimum B2B closure. |
| src/app/provider/services/page.tsx | REQUIRED_GATE7_CHANGE | Authorized same-tenant service creation/read-back used by real browser proof. |
| src/components/contacts/contact-detail-view.tsx | UNRELATED_PRODUCT_CHANGE | CRM custom-field read-back repair and encoding churn. |
| src/lib/api-keys/scopes.ts | REQUIRED_GATE7_CHANGE | Required compile/API scope contract of the existing requireOperator helper; no new API-key feature implementation. |
| src/whatsmedi/agent-runtime/agents/appointment.ts | UNRELATED_PRODUCT_CHANGE | Patient appointment action capability expansion. |
| src/whatsmedi/agent-runtime/whatsapp-health-adapter.test.ts | UNRELATED_PRODUCT_CHANGE | Tests for the preceding patient health changes. |
| src/whatsmedi/agent-runtime/whatsapp-health-adapter.ts | UNRELATED_PRODUCT_CHANGE | Patient appointment command and health identity changes outside B2B-only hook. |
| src/whatsmedi/identity/repository.ts | UNRELATED_PRODUCT_CHANGE | Person-to-contact lookup for healthcare execution; baseline identity remains a B2B dependency. |
| src/whatsmedi/identity/supabase-repository.ts | UNRELATED_PRODUCT_CHANGE | Implementation of preceding lookup; baseline file retained. |
| src/whatsmedi/medcaregpt/action-execution.test.ts | REQUIRED_GATE7_CHANGE | Regression for account-scoped replay, consent checks and concurrency. |
| src/whatsmedi/medcaregpt/action-execution.ts | REQUIRED_GATE7_CHANGE | Account-scoped idempotency, replay policy revalidation and concurrent coalescing used by minimum reliability proof. Preserve fixes; optional executionId product plumbing not necessary to B2B. |
| src/whatsmedi/medcaregpt/action-orchestrator.test.ts | UNRELATED_PRODUCT_CHANGE | Regression for adjacent orchestration changes. |
| src/whatsmedi/medcaregpt/action-orchestrator.ts | UNRELATED_PRODUCT_CHANGE | Adjacent agent selection/capability policy hardening, not imported by minimum B2B runtime. |
| src/whatsmedi/medcaregpt/healthcare-action-handlers.test.ts | UNRELATED_PRODUCT_CHANGE | Provider-directory healthcare handler test outside B2B workspace proof. |
| src/whatsmedi/medcaregpt/healthcare-action-handlers.ts | UNRELATED_PRODUCT_CHANGE | Patient appointment transaction plumbing. |

## Untracked Categories

These counts sum to the original 217 entries, not the entire repository dirty tree. Supplemental Gate 7 scripts/docs/configs outside that earlier scope are explicitly allowlisted separately.

- REQUIRED_SOURCE: 33
- TEST/EVIDENCE: 57
- GENERATED: 2
- BACKUP/LEGACY: 85
- LOCAL_ENVIRONMENT: 0
- OTHER: 40

REQUIRED_SOURCE consists of 21 app/helper files and 12 migration files. TEST/EVIDENCE includes 57 unit/hosted/fixture/support entries; ship only the selected proof closure, not every hosted-write harness. GENERATED includes two build-control JSON files. BACKUP/LEGACY consists of 85 superseded/abandoned copies. OTHER comprises 40 adjacent product modules/routes, not required by the chosen B2B/proof dependency graph. LOCAL_ENVIRONMENT=0 in this src/migrations subset; actual .env files, Supabase temp/branches, Docker volumes and credential files elsewhere remain excluded.

## Exact New Required Source Files

- src/app/api/provider/experience/route.ts
- src/app/api/provider/provision/route.ts
- src/app/api/provider/requests/route.ts
- src/app/api/provider/supply/route.ts
- src/app/api/v1/crm/actions/route.ts
- src/app/api/v1/crm/journeys/route.ts
- src/app/provider/appointments/request-inbox.tsx
- src/app/provider/dashboard-view.tsx
- src/app/provider/handoff/page.tsx
- src/app/provider/onboarding.tsx
- src/app/provider/services/service-form.tsx
- src/whatsmedi/carenetwork/service.ts
- src/whatsmedi/operations/account-authorization.ts
- src/whatsmedi/operations/auth.ts
- src/whatsmedi/operations/legacy-route.ts
- src/whatsmedi/operations/provider-signup.ts
- src/whatsmedi/operations/service.ts
- src/whatsmedi/provider-experience/composer.ts
- src/whatsmedi/provider-experience/page-auth.ts
- src/whatsmedi/provider-experience/service.ts
- src/whatsmedi/provider-experience/whatsapp-handoff.ts

## Supplemental Required Release/Proof Files

- scripts/gate7/README.md
- scripts/gate7/local-b2b-proof.mjs
- src/app/api/health/route.test.ts
- src/app/api/whatsapp/webhook/route.test.ts
- src/lib/broadcast-retry.test.ts
- src/lib/deployment-config.test.ts
- src/lib/rate-limit.test.ts
- src/lib/runtime-config.test.ts
- src/lib/webhooks/deliver.test.ts
- src/lib/whatsapp/encryption.test.ts
- src/lib/whatsapp/webhook-signature.test.ts
- src/whatsmedi/medcaregpt/action-execution.test.ts
- src/whatsmedi/operations/account-authorization.test.ts
- src/whatsmedi/operations/provider-signup.test.ts
- src/whatsmedi/operations/testing/b2b-network-guard.ts
- src/whatsmedi/operations/testing/gate7-capacity-recovery.test.ts
- src/whatsmedi/operations/testing/production-target-guard.test.ts
- src/whatsmedi/provider-experience/b2b-synthetic-e2e.test.ts
- src/whatsmedi/provider-experience/experience.test.ts
- src/whatsmedi/provider-experience/whatsapp-handoff.test.ts
- supabase/migrations/048_whatsmedi_crm_actions.sql
- supabase/migrations/20260924231049_whatsmedi_gate2_transactions.sql
- supabase/migrations/20260926090000_whatsmedi_action_execution.sql
- supabase/migrations/20260926120000_whatsmedi_operational_spines.sql
- supabase/migrations/20260926121000_whatsmedi_one_value_foundation.sql
- supabase/migrations/20260926122000_whatsmedi_crm_authorized_transactions.sql
- supabase/migrations/20260926123000_whatsmedi_signed_provider_handoff.sql
- supabase/migrations/20260926140000_whatsmedi_journey_attribution.sql
- supabase/migrations/20260927090000_whatsmedi_health_os_transactions.sql
- supabase/migrations/20260927110000_whatsmedi_gate4_operational_execution.sql
- supabase/migrations/20261003120000_whatsmedi_gate5_supply.sql
- supabase/migrations/20261006120000_whatsmedi_b2b_table_privileges.sql
- vitest.b2b-isolated.config.ts
- vitest.config.ts
- vitest.gate7-safe.config.ts

The full dependency closure, baseline-retained files and all 217 classified paths are enumerated in gate7-release-classification-20261006.json. It is a proposed manifest, not an assembled/built artifact; do not approve a blanket git add .

## Missing Migration Decisions

### 20260926090000
PURPOSE=Durable action claim/appointment/finish RPCs and execution table.
PRODUCTION_DDL_ALREADY_PRESENT=YES: table/RLS/constraints/indexes and RPC signatures/security/ACLs match; body token hashes match despite whitespace/comments.
ACTUAL_SCHEMA_CHANGE_REQUIRED=NONE for catalog DDL.
DEPENDENCIES=Accounts, canonical person membership/consent/contact mapping, appointments/follow-ups and AI audit.
DATA_MIGRATION_REQUIRED=No patient/user migration or backfill.
RISK=Replaying CREATE TABLE/FUNCTION collides with existing objects.
SAFE_TO_APPLY=NO as original file; conditional history repair after reviewed attestation.
RECOMMENDED_ACTION=History-only repair; do not recreate functions/table.

### 20260926120000
PURPOSE=Provider/clinic/trial/service/journey/command/consent/communication operational spine and server authorization.
PRODUCTION_DDL_ALREADY_PRESENT=YES: expected objects, core RPCs, indexes, table RLS/ACL boundaries present; later operate wrapper supersedes this original version.
ACTUAL_SCHEMA_CHANGE_REQUIRED=NONE for this original DDL; wrapper fix belongs to 20261006120000.
DEPENDENCIES=Canonical identity/CRM/account/auth objects; 048 CRM actions.
DATA_MIGRATION_REQUIRED=No patient backfill. Seeded care_request definition is historical reference data; current row values were not read.
RISK=Non-idempotent creates/add-column operations collide; replay may overwrite newer wrappers.
SAFE_TO_APPLY=NO as original file; conditional history repair after reference-data checksum evidence.
RECOMMENDED_ACTION=History-only candidate; preserve later wrappers and production ACL defaults.

### 20260926121000
PURPOSE=Provider classification, operational permissions/roles, value ledger, authorized workspace and handoff.
PRODUCTION_DDL_ALREADY_PRESENT=YES: schema, permissions/experience RPCs, handoff/value tables and attribution trigger present; trigger-only EXECUTE ACL varies by environment.
ACTUAL_SCHEMA_CHANGE_REQUIRED=NONE for this original DDL.
DEPENDENCIES=20260926120000 and existing health event/audit infrastructure.
DATA_MIGRATION_REQUIRED=Original file inserts provider-type and role reference rows. Current seed contents are UNVERIFIED under catalog-only scope; no patient migration proposed.
RISK=CREATE/ALTER/RENAME and seed INSERT would collide or damage wrapper versioning if blindly replayed.
SAFE_TO_APPLY=NO as original file; history repair conditional on approved reference-data checks, with no row contents exposed.
RECOMMENDED_ACTION=History-only candidate; do not repeat seeds or rename functions.

### 20260926122000
PURPOSE=Authorized legacy CRM transaction RPC with contact/person/resource ownership, consent and audit.
PRODUCTION_DDL_ALREADY_PRESENT=YES: function body, signature, security/config/owner and ACL match.
ACTUAL_SCHEMA_CHANGE_REQUIRED=NONE.
DEPENDENCIES=Operational permission/consent helpers, CRM tables, person mapping and audit.
DATA_MIGRATION_REQUIRED=No migration/backfill; writes only when called by future authorized operations.
RISK=CREATE FUNCTION collides with existing identical RPC.
SAFE_TO_APPLY=NO as original file; conditional history repair.
RECOMMENDED_ACTION=History-only repair; no function replacement.

### 20260926123000
PURPOSE=Signed provider recognition with channel relationship, current role, confirmation and durable inbound replay claim.
PRODUCTION_DDL_ALREADY_PRESENT=NO: whatsmedi_claim_provider_inbound is absent; dependencies are present.
ACTUAL_SCHEMA_CHANGE_REQUIRED=Create exactly one service-only SECURITY DEFINER RPC, revoke public/anon/authenticated EXECUTE and grant service_role EXECUTE.
DEPENDENCIES=Identity mapping, provider membership/permissions, profiles/auth phone confirmation, WhatsApp/message/conversation catalogs, operational commands and audit.
DATA_MIGRATION_REQUIRED=No fixture/user/credential/data migration. RPC writes only when subsequently called.
RISK=LOW/MEDIUM: new executable authorization boundary; must preserve search_path and grants.
SAFE_TO_APPLY=CONDITIONAL after backup, reviewed transaction/lock limits and targeted rehearsal; not authorized now.
RECOMMENDED_ACTION=Apply reviewed missing-function definition/ACLs only; record version after successful read-back.

### 20260926140000
PURPOSE=Forward-only journey actor attribution, step shape/sequence and constraints/index.
PRODUCTION_DDL_ALREADY_PRESENT=NO: all 12 catalog objects are absent.
ACTUAL_SCHEMA_CHANGE_REQUIRED=5 nullable columns, 2 FK constraints, 2 trigger functions, 2 insert triggers, 1 unique index.
DEPENDENCIES=Journeys/steps, auth.users and existing owner/state columns; canonical transition RPC locks journey FOR UPDATE before inserting steps.
DATA_MIGRATION_REQUIRED=NONE: no historical-row backfill; existing newly added nullable columns remain NULL.
RISK=MEDIUM: ALTER/index locks and FK validation; max(sequence)+1 relies on governed serialization for concurrent writers.
SAFE_TO_APPLY=CONDITIONAL after backup, bounded-lock/index planning and targeted concurrency check; not unconditional.
RECOMMENDED_ACTION=Apply additive missing objects with bounded locks; no drop/recreate of existing rows/tables.

### 20261006120000
PURPOSE=Fresh-environment ACL bootstrap plus explicit foreign provider/clinic denial in operate wrapper.
PRODUCTION_DDL_ALREADY_PRESENT=PARTIAL: every required table grant already exists in production; wrapper lacks foreign-service guard.
ACTUAL_SCHEMA_CHANGE_REQUIRED=Replace exactly one wrapper definition while preserving existing signature/owner/config/EXECUTE grants. No production table grants need adding.
DEPENDENCIES=20260926121000 wrapper, permission helper, trial/digital clinic/provider/clinic catalogs and operate_transaction.
DATA_MIGRATION_REQUIRED=NONE; no account/password/fixture migration.
RISK=LOW/MEDIUM: behavior changes foreign-service error from FK validation failure to authorization denial; keep entitlement/replay/classification checks.
SAFE_TO_APPLY=CONDITIONAL after backup, reviewed CREATE OR REPLACE and regression; no production execution now.
RECOMMENDED_ACTION=Apply wrapper-only forward correction, not blanket grants/revocations; record history after read-back.

## Semantic Reduction

RAW_SCHEMA_DIFFERENCES=743
REPRESENTATION_ONLY=92
EXPECTED_ENVIRONMENT_ACL_DIFFERENCES=637
REAL_APPLICATION_DDL_DIFFERENCES=14

92 representational differences: 42 UUID-default qualification differences (normalized expression and dependency names equal), 42 FK deparser differences (referenced tables/columns/actions identical), 5 policy auth/public qualification differences (same expressions and function dependencies), 3 action function formatting/comment differences (same SQL token sequence, quoted strings retained; signature/security/config/owner/ACL equal). No extension/system object requires replacement; ownership fingerprints match.

637 ACL differences: 610 table grant entries plus 27 function ACL-only differences. These are REAL access metadata differences, not 637 bugs or formatting changes. Preserve the production baseline/default grants, model them explicitly as an environment-compatibility exception or reproduce that baseline locally before final certification. Do not revoke all of them to match a fresh local database. New server-mediated provider/service/command/handoff/CRM boundaries already match; local RLS proof is not production RLS execution proof. No semantic RLS/policy change is established. Trigger-only EXECUTE variation does not require invoking those triggers as public RPCs.

14 real application DDL object differences are enumerated below. Twelve belong to one additive journey migration; one is the absent signed-provider claim; one is the changed service authorization wrapper. They reduce to THREE reviewed DDL units, not 743 fixes.

- LOCAL_ONLY: columns public.whatsmedi_journey_steps.assigned_user_id
- LOCAL_ONLY: columns public.whatsmedi_journey_steps.sequence
- LOCAL_ONLY: columns public.whatsmedi_journey_steps.status
- LOCAL_ONLY: columns public.whatsmedi_journey_steps.step_type
- LOCAL_ONLY: columns public.whatsmedi_journeys.created_by
- LOCAL_ONLY: constraints public.whatsmedi_journey_steps.whatsmedi_journey_steps_assigned_user_id_fkey
- LOCAL_ONLY: constraints public.whatsmedi_journeys.whatsmedi_journeys_created_by_fkey
- LOCAL_ONLY: functions public.whatsmedi_claim_provider_inbound(p_account uuid, p_contact uuid, p_conversation uuid, p_message text, p_phone_number_id text, p_sender_phone text, p_sender_user_id text)
- LOCAL_ONLY: functions public.whatsmedi_journey_attribution()
- LOCAL_ONLY: functions public.whatsmedi_journey_step_shape()
- CHANGED: functions public.whatsmedi_operate(p_account uuid, p_actor uuid, p_key text, p_operation text, p_payload jsonb)
- LOCAL_ONLY: indexes public.whatsmedi_journey_steps.whatsmedi_journey_steps_sequence
- LOCAL_ONLY: triggers public.whatsmedi_journey_steps.whatsmedi_journey_steps_shape
- LOCAL_ONLY: triggers public.whatsmedi_journeys.whatsmedi_journeys_attribution

No critical tenant-isolation bypass is proved by these catalog reads. Two HIGH/release-blocking function issues: signed provider claim absent; foreign-service guard absent (existing FK denial still prevents insertion, so absence is not evidence of a cross-tenant data leak). Journey attribution/sequence drift is additive and MEDIUM operational risk. Backup remains the independent CRITICAL blocker.

## Smallest Ordered Closure Sequence

1. Assemble the proposed clean candidate from tracked baseline plus explicit B2B/proof allowlist, without modifying/reverting the original dirty tree. Separate mixed webhook product hunks and retain baseline unrelated pages/helpers. Freeze a source manifest.
2. Prepare the three exact forward DDL units and reviewed migration-history repair plan; model production ACL defaults locally without relaxing server-mediated boundaries. Obtain reference-data checksum evidence for provider types/operational roles/care_request before declaring four history-only candidates fully reconciled. Current catalog-only work did not read those rows. Rehearse only this delta locally; then run ONE final canonical candidate regression/typecheck/build and real B2B proof. Do not start this batch now.
3. After successful final candidate checks, create the immutable commit/tag and record source manifest/build-image digest. No commit/tag is created now.
4. Establish a securely retained, recoverable production backup and restore capability, using existing managed evidence if available; otherwise request the separately specified backup mechanism/access/billing approval. Zero listed snapshots plus WAL-G enabled is not enough.
5. Obtain explicit approval for the exact three reviewed DDL units, seven history reconciliations, bounded-lock procedure and rollback plan. Apply no backfill, users, fixtures or blanket ACL changes. History records must reflect verified present definitions, not conceal unapplied work.
6. Deploy the exact approved immutable artifact once, preserving credentials/configuration. No automatic unrelated product rollout.
7. Read-only certify deployment digest/source manifest, repaired history and semantic public schema including explicit expected ACL/formatting exceptions.
8. Read-only production domain/health/routes smoke plus separately approved controlled authenticated smoke if a new session or side effect is required; no synthetic production fixtures or external WhatsApp sends. Close Gate 7 only when backup, artifact, schema and smoke evidence all pass. Gate 8 remains NOT STARTED.

MINIMUM_PRODUCTION_CHANGES_REQUIRED=Three DDL units (one missing function + twelve additive journey objects + one wrapper replacement), up to seven verified migration-history repairs and one immutable deployment; zero patient/account-data migrations, zero secret/config changes, zero blanket RLS/ACL changes. Reference seeds require validation before history-only certification.
BACKUP_PREREQUISITE=Verified retained snapshot ID/time/status/retention/access/encryption plus approved recovery procedure before any production DDL/deployment.
ESTIMATED_REMAINING_GATE7_WORK=One local candidate/reconciliation/regression batch, one separately approved backup/schema/deployment batch, one parity/smoke certification batch. Approximately 1-2 engineering days if access/backup availability and final delta rehearsal are straightforward; external approvals/provider availability can extend this. Estimate, not a guaranteed completion time.

PRODUCTION_WRITES=0
DEPLOYMENTS=0
APPROVAL_REQUIRED=NONE (planning only; execution not authorized)
GATE_7_VERDICT=OPEN
GATE_8=NOT_STARTED
