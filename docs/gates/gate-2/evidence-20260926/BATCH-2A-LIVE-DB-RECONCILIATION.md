# Gate 2 Batch 2A — live database reconciliation

Read-only inspection. No migration was applied, no history row was inserted, no backfill ran, and no object was dropped.

Inspection time: 2026-09-26.

Method:

- Local files under `supabase/migrations/` were read and not executed.
- Remote history: Supabase CLI 2.117.0 `migration list --linked`, then a `SELECT` of `supabase_migrations.schema_migrations`.
- Live schema: `SELECT` only against `pg_catalog` and `information_schema` through `supabase db query --linked`.
- Journey and step counts were taken as counts. No patient or provider row contents were selected.

Linked project history latest version: `20260924231049`. History row count: 50.

## 1. Local migrations

These files were not executed.

### `20260926120000_whatsmedi_operational_spines.sql`

- Purpose: create the operational spine, including the canonical journey tables and the first `whatsmedi_operate` / `whatsmedi_patient_360` functions.
- Tables created: `whatsmedi_organisations`, `whatsmedi_clinics`, `whatsmedi_providers`, `whatsmedi_provider_clinics`, `whatsmedi_digital_clinics`, `whatsmedi_trial_entitlements`, `whatsmedi_services`, `whatsmedi_journey_definitions`, `whatsmedi_needs`, `whatsmedi_journeys`, `whatsmedi_journey_steps`, `whatsmedi_operational_commands`, `whatsmedi_consent_evidence`, `whatsmedi_journey_communications`.
- Columns added to existing tables: `journey_id` on `whatsmedi_crm_actions`, `whatsmedi_appointments`, `whatsmedi_follow_ups`, `whatsmedi_outcomes`; `owner_user_id` on `whatsmedi_crm_actions` and `whatsmedi_follow_ups`.
- Journey columns: `id`, `account_id`, `person_id`, `contact_id`, `conversation_id`, `need_id`, `definition_code`, `definition_version`, `owner_user_id`, `state`, `service_id`, `created_at`, `updated_at`. No `created_by`.
- Step columns: `id`, `account_id`, `journey_id`, `state`, `owner_user_id`, `completed_at`, `evidence`. No `step_type`, `status`, `sequence`, or `assigned_user_id`.
- Indexes: partial unique indexes on `journey_id` for appointments, follow-ups, and outcomes. Primary and unique indexes come from table constraints, including unique `(journey_id, state)` on steps and unique `(account_id, id)` on journeys.
- Constraints: eleven-state check on `whatsmedi_journeys.state`; composite foreign keys to person accounts, contacts, needs, and services; primary key `(account_id, command_key)` on operational commands.
- RLS: enabled on the new tables and on the CRM transaction tables named in the loop. Client grants revoked from `anon` and `authenticated`. `service_role` granted. No client policies are created.
- Functions: `whatsmedi_require_operator`, `whatsmedi_require_consent`, `whatsmedi_operate`, `whatsmedi_patient_360`. Execute granted only to `service_role`.
- Data writes: one reference insert into `whatsmedi_journey_definitions` (`care_request`, version 1). No journey-row backfill.
- Destructive statements: none that drop tables or delete rows. `CREATE TABLE` and `CREATE FUNCTION` are not idempotent. `REVOKE` removes client privileges.
- Depends on earlier identity, consent, CRM, conversation, and account tables. Does not depend on `20260926121000` or later.

### `20260926121000_whatsmedi_one_value_foundation.sql`

- Purpose: permissions, staff roles, value attribution, provider experience, and wrappers around the spine functions.
- Tables created: `whatsmedi_provider_types`, `whatsmedi_operational_roles`, `whatsmedi_staff_roles`, `whatsmedi_value_events`, `whatsmedi_provider_handoffs`.
- Columns: `provider_type` added to `whatsmedi_organisations`, not null, default `CLINIC`.
- Indexes and constraints: primary keys on the new tables; `staff_roles` primary key `(account_id, user_id)`; check that staff role is not `owner` or `admin`.
- RLS: enabled on the five new tables. Client grants revoked. No policies created.
- Functions: `whatsmedi_permissions`, `whatsmedi_require_permission`, wrapper `whatsmedi_operate`, wrapper `whatsmedi_patient_360`, `whatsmedi_attribute_event`, `whatsmedi_provider_experience`.
- Triggers: `whatsmedi_value_attribution` after insert on `whatsmedi_health_events`.
- Data writes: inserts into `whatsmedi_provider_types` and `whatsmedi_operational_roles`.
- Destructive or non-replayable statements: `ALTER FUNCTION whatsmedi_operate ... RENAME TO whatsmedi_operate_transaction`; the same rename for `whatsmedi_patient_360`; `REVOKE` of execute on the renamed inner functions from `service_role`; `CREATE FUNCTION` without `OR REPLACE`.
- Depends on `20260926120000` because it renames the functions that migration created.

### `20260926122000_whatsmedi_crm_authorized_transactions.sql`

- Purpose: `whatsmedi_crm_transaction` for staff-recorded CRM writes that reject a caller-supplied `journeyId`.
- Tables, columns, indexes, constraints, RLS, triggers: none created.
- Functions: `whatsmedi_crm_transaction(uuid, uuid, text, jsonb)`. Execute revoked from `public`, `anon`, and `authenticated`, granted to `service_role`.
- Data writes: none in the migration. The function writes CRM and audit rows only when later called.
- Destructive statements: none. `CREATE FUNCTION` is not idempotent.
- Depends on `20260926121000` (`whatsmedi_require_permission`) and on journey columns added by `20260926120000`.

### `20260926123000_whatsmedi_signed_provider_handoff.sql`

- Purpose: `whatsmedi_claim_provider_inbound` for a verified provider `/provider` handoff.
- Tables, columns, indexes, constraints, RLS, triggers: none.
- Functions: `whatsmedi_claim_provider_inbound(uuid, uuid, uuid, text, text, text, text)`. Execute granted only to `service_role`.
- Data writes: none in the migration. The function inserts audit and operational-command rows when later called.
- Destructive statements: none. `CREATE FUNCTION` is not idempotent.
- Depends on `20260926121000` (`whatsmedi_permissions`) and on `whatsmedi_operational_commands` from `20260926120000`.

`20260926140000_whatsmedi_journey_attribution.sql` is outside the requested replay range. It is local only. It adds nullable `created_by` and step-shape columns, insert triggers, and a unique `(journey_id, sequence)` index. It contains no `UPDATE` and no `SET NOT NULL`. It was not applied during this inspection.

## 2. Remote migration history

`schema_migrations` has 50 rows. Latest version is `20260924231049`. Versions `20260926090000` through `20260926140000` are absent. `migration list --linked` shows an empty remote column for every version below.

| Migration version | Local file exists | Remote history says applied |
| --- | --- | --- |
| 20260926120000 | YES | NO |
| 20260926121000 | YES | NO |
| 20260926122000 | YES | NO |
| 20260926123000 | YES | NO |
| 20260926140000 | YES | NO |

No history row was repaired.

## 3. Actual live schema

Journey-related tables all exist, with row-level security enabled and forced row security left at the default off. Policies on these tables: none. Grants observed for `anon` and `authenticated`: none. `service_role` has table privileges.

`whatsmedi_journeys` row count: 0. `whatsmedi_journey_steps` row count: 0. `whatsmedi_journey_definitions` row count: 1. Counts only; no row bodies were read.

### `public.whatsmedi_journeys`

| Column | Type | Nullable | Default |
| --- | --- | --- | --- |
| id | uuid | NO | `gen_random_uuid()` |
| account_id | uuid | NO | none |
| person_id | uuid | NO | none |
| contact_id | uuid | NO | none |
| conversation_id | uuid | NO | none |
| need_id | uuid | YES | none |
| definition_code | text | NO | `'care_request'` |
| definition_version | integer | NO | `1` |
| owner_user_id | uuid | NO | none |
| state | text | NO | `'CREATED'` |
| service_id | uuid | YES | none |
| created_at | timestamptz | NO | `now()` |
| updated_at | timestamptz | NO | `now()` |

`created_by` is absent.

- Primary key: `id`.
- Unique: `(account_id, id)`.
- Foreign keys: `(account_id, person_id)` to person accounts; `(account_id, contact_id)` to contacts; `(account_id, need_id)` to needs; `(account_id, service_id)` to services; `conversation_id` to conversations; `definition_code` to journey definitions; `owner_user_id` to `auth.users`.
- Check: `state` is one of the eleven canonical states.
- Indexes: primary key and `(account_id, id)` unique index.
- Triggers: none.

### `public.whatsmedi_journey_steps`

Columns: `id` uuid not null default `gen_random_uuid()`; `account_id` uuid not null; `journey_id` uuid not null; `state` text not null; `owner_user_id` uuid not null; `completed_at` timestamptz not null default `now()`; `evidence` jsonb not null default `'{}'`.

`step_type`, `status`, `sequence`, and `assigned_user_id` are absent. Unique index `whatsmedi_journey_steps_sequence` is absent.

- Primary key: `id`.
- Unique: `(journey_id, state)`.
- Foreign keys: `(account_id, journey_id)` to journeys; `owner_user_id` to `auth.users`.
- Triggers: none.

### Related tables

- `whatsmedi_journey_definitions`: `code` text primary key, `version` integer not null, `name` text not null. RLS enabled. No policies.
- `whatsmedi_journey_communications`: columns match the local file, including status check `queued|sending|sent|failed|uncertain` and purpose check `care_coordination|follow_up`. Primary key `id`. Unique `(account_id, id)`. Foreign keys to journeys, conversations, and messages. RLS enabled. No policies. No triggers.
- `whatsmedi_needs`: includes `created_by` uuid not null referencing `auth.users`. This column belongs to `20260926120000`, not to the attribution migration. RLS enabled. No policies.
- `whatsmedi_operational_commands`: primary key `(account_id, command_key)`. RLS enabled. No policies. No triggers.
- `whatsmedi_consent_evidence`: primary key `id`. Foreign keys to accounts, person authorizations, and `auth.users`. RLS enabled. No policies.
- `journey_id` uuid exists on `whatsmedi_crm_actions`, `whatsmedi_appointments`, `whatsmedi_follow_ups`, and `whatsmedi_outcomes`.
- `owner_user_id` uuid exists on `whatsmedi_crm_actions` and `whatsmedi_follow_ups`.
- Partial unique indexes exist: `whatsmedi_appointments_journey_id_idx`, `whatsmedi_follow_ups_journey_id_idx`, `whatsmedi_outcomes_journey_id_idx`.
- `whatsmedi_organisations.provider_type` text exists.
- `whatsmedi_health_events` has trigger `whatsmedi_value_attribution` calling `whatsmedi_attribute_event`.

### Functions present

`whatsmedi_require_operator`, `whatsmedi_require_consent`, `whatsmedi_operate`, `whatsmedi_operate_transaction`, `whatsmedi_patient_360`, `whatsmedi_patient_360_projection`, `whatsmedi_permissions`, `whatsmedi_require_permission`, `whatsmedi_attribute_event`, `whatsmedi_provider_experience`, `whatsmedi_crm_transaction`.

### Functions absent

`whatsmedi_claim_provider_inbound`, `whatsmedi_journey_attribution`, `whatsmedi_journey_step_shape`.

## 4. Three-way reconciliation

Local expectation means the object defined by the local migration file. History means `schema_migrations`. Live means the catalog inspected above.

| Object | Local expectation | Remote history | Live schema | Class |
| --- | --- | --- | --- | --- |
| Journey tables and eleven-state check from 20260926120000 | defined | version not applied | present and matching | HISTORY-ONLY MISMATCH |
| Journey steps unique `(journey_id, state)` | defined | version not applied | present | HISTORY-ONLY MISMATCH |
| Needs, commands, consent evidence, journey communications, journey definition | defined | version not applied | present | HISTORY-ONLY MISMATCH |
| `journey_id` / `owner_user_id` link columns and partial unique indexes | defined | version not applied | present | HISTORY-ONLY MISMATCH |
| `whatsmedi_operate` and `whatsmedi_patient_360` plus renamed inner functions | defined across 120000 and 121000 | both versions not applied | both public names and both `*_transaction` / `*_projection` names exist | HISTORY-ONLY MISMATCH |
| Permission, role, value, and provider-experience objects from 20260926121000 | defined | version not applied | tables, `provider_type`, functions, and value trigger present | HISTORY-ONLY MISMATCH |
| `whatsmedi_crm_transaction` from 20260926122000 | defined | version not applied | present | HISTORY-ONLY MISMATCH |
| RLS enabled, no client policies, client grants absent, `service_role` granted | defined | versions not applied | matches on inspected journey tables | HISTORY-ONLY MISMATCH |
| `whatsmedi_claim_provider_inbound` from 20260926123000 | defined, not yet applied | version not applied | absent | MATCH |
| `created_by` and step-shape columns, triggers, and sequence index from 20260926140000 | defined, not yet applied | version not applied | absent | MATCH |

There is no schema-only mismatch and no case where history says applied while the object is missing.

## 5. Safety analysis

Replaying `20260926120000` through `20260926123000` against this database would be unsafe.

Statements that must never be replayed:

- Every `CREATE TABLE` and `CREATE FUNCTION` in `20260926120000`, `20260926121000`, and `20260926122000`. Those objects already exist, and the statements are not idempotent.
- The function renames in `20260926121000`. The live database already has both the wrapper and the renamed inner function. A rename of the current `whatsmedi_operate` onto the existing `whatsmedi_operate_transaction` name is a conflict with the live API.
- The `REVOKE` statements in those three files, especially the revoke of `service_role` execute on the inner functions.
- The reference `INSERT` statements. The definition row is already present (`definition_rows = 1`).
- `ALTER TABLE ... ADD COLUMN` for `journey_id`, `owner_user_id`, and `provider_type`. Those columns already exist and the statements are not `IF NOT EXISTS`.
- `20260926123000` must not be included in any replay of that range. Its function is absent, so a lone create could succeed, while the earlier files in the same range would collide with live objects. `supabase db push` would try to apply the whole missing chain, including `20260926090000` and `20260926120000` through `20260926140000`. That command must not be used.

Equivalent objects for `20260926120000`, `20260926121000`, and `20260926122000` are already live.

Genuinely absent objects:

- `whatsmedi_claim_provider_inbound` from `20260926123000`.
- Attribution columns, triggers, and the sequence index from `20260926140000`.

No required journey object from the already-executed spine is absent. The absent objects are the two migrations that were never applied. Journey row count is 0 and step row count is 0, so a `created_by` backfill has no rows to change. The current attribution file does not update existing rows. A backfill is not required.

Gate 2A authorization and journey commands do not need a new reconciliation migration. The live spine already matches `20260926120000` through `20260926122000`. An additive file cannot repair history by itself, and a new migration must not be used as a substitute for replaying those three files.

Migration history for `20260926120000`, `20260926121000`, and `20260926122000` can be reconciled by recording those versions only, without changing schema. `20260926123000` and `20260926140000` must stay unrecorded until their objects actually exist. Recording them now would make history claim a schema that is not present.

Application compatibility with the live schema now:

- Account authorization and journey command paths are compatible. Production inserts do not name `created_by` or the step-shape columns, and those columns are absent, so current writes do not depend on them.
- `whatsmedi_operate`, `whatsmedi_patient_360`, and `whatsmedi_crm_transaction` are present.
- The signed provider inbound path is not compatible. `whatsmedi_claim_provider_inbound` is absent, so a call to that function cannot succeed until that migration is applied for the first time under a separate authorization.

## 6. Recommended reconciliation

**B. MIGRATION-HISTORY RECONCILIATION ONLY**

Record `20260926120000`, `20260926121000`, and `20260926122000` in `supabase_migrations.schema_migrations` only. Do not record `20260926123000` or `20260926140000`. Do not run `supabase db push`. Do not execute the SQL in those migration files. Do not add columns, functions, triggers, or backfill rows as part of this repair.

This recommendation was not performed.

A new forward migration is not required to close the history/schema mismatch. If a later authorization applies `20260926140000`, that existing file is already forward-only, additive, non-destructive, and idempotent. It must be a first apply, not a rewrite of `20260926120000` through `20260926123000`.

## 7. Evidence boundary

Catalog and history were inspected with read-only statements. This file is the only file written by this reconciliation.

LIVE DB WRITES: 0
MIGRATIONS APPLIED: 0
BACKFILLS EXECUTED: 0
DESTRUCTIVE OPERATIONS: 0

LOCAL MIGRATION STATE: KNOWN
REMOTE MIGRATION HISTORY: KNOWN
ACTUAL LIVE SCHEMA: KNOWN

RECOMMENDATION: B

READY FOR HUMAN DB DECISION: YES

## 8. Why the later authorization answer was NO, and what the follow-up proved

The human-review pass answered SAFE FOR HUMAN AUTHORIZATION = NO because the catalog evidence then on hand did not prove the complete durable effect of any version from `20260926120000` through `20260926123000`.

The unproven items were:

- The `care_request` seed row. Only a count of 1 was known.
- The seven `whatsmedi_provider_types` rows and the ten `whatsmedi_operational_roles` permission rows.
- Function source text. Only names and argument lists were known.
- Execute grants, including the `service_role` revoke on `whatsmedi_operate_transaction` and `whatsmedi_patient_360_projection`.
- Constraints, nullability, and the `provider_type` foreign key on the non-journey tables.
- Client grants on those tables.

That was missing evidence. It was not a demonstrated schema mismatch. No history command was authorized, and none was run.

A further read-only pass then compared those items. No database write was performed.

Proven by exact `md5(prosrc)` match with the local `$$` bodies:

| Live function | Matches local body |
| --- | --- |
| `whatsmedi_require_operator` | `20260926120000` `abecbdd2dee1d3ec0f4d68f44b59923f` |
| `whatsmedi_require_consent` | `20260926120000` `d1be6db3ca9ec21bfc175a8d697a1dbd` |
| `whatsmedi_operate_transaction` | original `whatsmedi_operate` in `20260926120000` `160d0f3d3efc9de3b483631e1d5d5e5d` |
| `whatsmedi_patient_360_projection` | original `whatsmedi_patient_360` in `20260926120000` `35249fa352c0be0744ba37fccc01977a` |
| `whatsmedi_permissions` | `20260926121000` `c3f0408f967ba1a05c7abf11603910ed` |
| `whatsmedi_require_permission` | `20260926121000` `4175d6700363570a2c313c3aea72f6d5` |
| `whatsmedi_operate` | wrapper in `20260926121000` `f765689a349c30b5c252a7260bacd8d7` |
| `whatsmedi_patient_360` | wrapper in `20260926121000` `99b219798e22e9f03ad96e07345bdeae` |
| `whatsmedi_attribute_event` | `20260926121000` `5230310119d70b7682008df10652997b` |
| `whatsmedi_provider_experience` | `20260926121000` `b1fe7bfd146f4491efc4b7e37949b53b` |
| `whatsmedi_crm_transaction` | `20260926122000` `6b6723eae559bb22e71ac046d599a7a9` |

`whatsmedi_claim_provider_inbound` is still absent. Its local body hash is `5a695230098503da819454137b94bb53` and was not found in the live catalog.

Reference rows, not patient or provider rows:

- `whatsmedi_journey_definitions`: one row, `care_request`, version 1, name `Care request and follow-up`.
- `whatsmedi_provider_types`: `DOCTOR`, `CLINIC`, `HOSPITAL`, `DIAGNOSTIC_LAB`, `PHARMACY`, `HOMECARE`, `WELLNESS`, with the labels from `20260926121000`.
- `whatsmedi_operational_roles`: `owner`, `admin`, `clinician`, `front_desk`, `nurse`, `care_team`, `operations`, `accounts`, `lab_technician`, `pharmacy_staff`, with the permission arrays from that file.

`whatsmedi_organisations.provider_type` is `text`, not null, default `'CLINIC'`, foreign key to `whatsmedi_provider_types(code)`. Constraints on organisations, clinics, providers, provider clinics, digital clinics, trial entitlements, services, staff roles, value events, and provider handoffs match the local files. `anon`, `authenticated`, and `public` have no table grants on those relations. Function ACLs are owner execute plus `service_role` execute, except `whatsmedi_operate_transaction` and `whatsmedi_patient_360_projection`, which are owner-only. Every listed function is security definer with `search_path=pg_catalog, pg_temp`.

### Compact result after that proof

| Version | Local file | Expected durable effects | Live effects proven | Live effects not proven | Remote history | Safe to mark applied | Exact reason |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 20260926120000 | `supabase/migrations/20260926120000_whatsmedi_operational_spines.sql` | Spine tables, journey state check, link columns, partial unique indexes, RLS with no client policies, four functions, one definition seed | All of those effects, including exact function bodies and the `care_request` seed | None | Not applied | YES | Complete durable effect is present. Marking it would be history metadata only. This pass does not do that. |
| 20260926121000 | `supabase/migrations/20260926121000_whatsmedi_one_value_foundation.sql` | Provider types, operational roles, staff roles, value events, handoffs, `provider_type`, renamed inner functions, wrappers, attribution trigger, reference seeds | All of those effects, including exact bodies, seeds, trigger, grants, and constraints | None | Not applied | YES | Complete durable effect is present. This pass does not record history. |
| 20260926122000 | `supabase/migrations/20260926122000_whatsmedi_crm_authorized_transactions.sql` | `whatsmedi_crm_transaction` body and service-role-only execute | Exact body and ACL | None | Not applied | YES | Complete durable effect is present. This pass does not record history. |
| 20260926123000 | `supabase/migrations/20260926123000_whatsmedi_signed_provider_handoff.sql` | `whatsmedi_claim_provider_inbound` | Function absence | The function itself, because it is not installed | Not applied | NO | History and schema agree it is not applied. Marking it would be false. |

### Current decision

The evidence gap that produced SAFE FOR HUMAN AUTHORIZATION = NO is closed for `20260926120000` through `20260926122000`. Those historical files already describe the live database, so they must not be edited or replayed. `20260926123000` must stay unmarked and unreplayed.

Safest resolution chosen here: **A. Leave historical migration history unchanged and document this baseline.**

Batch 2A application code calls `whatsmedi_operate` only after an application authorization token. That function's live body matches `20260926121000`, and the journey tables it writes already exist. The code does not require `created_by` or the step-shape columns. No database change is required for that path.

`src/whatsmedi/provider-experience/whatsapp-handoff.ts` calls `whatsmedi_claim_provider_inbound`. That function is absent. A synthetic Batch 2A proof must not call the signed inbound handoff.

A later synthetic proof, not performed here, can create a disposable auth user, membership, person, contact, and conversation, then call `whatsmedi_operate` for entry and one legal transition. That writes synthetic application rows only. It must not change schema, grants, policies, or `schema_migrations`.

UNRESOLVED BLOCKER: none for Batch 2A journey and authorization compatibility. `20260926123000` remains unapplied on purpose.
BLOCKER TYPE: 1. Missing evidence only. Resolved by this read-only pass.
DATABASE CHANGE REQUIRED FOR BATCH 2A: NO
CURRENT LIVE SCHEMA COMPATIBLE WITH BATCH 2A CODE: YES
MIGRATION HISTORY CAN REMAIN UNCHANGED FOR NOW: YES
SAFE SYNTHETIC LIVE E2E POSSIBLE: YES
RECOMMENDED NEXT ACTION: A

LIVE DB WRITES PERFORMED: 0
MIGRATIONS APPLIED: 0
MIGRATION HISTORY MODIFIED: 0
BACKFILLS EXECUTED: 0
