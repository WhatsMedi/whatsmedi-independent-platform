# Gate 2 Batch 2A — authorization and journey foundation

**GATE 2 NOT CLOSED.** Gate 1 was not redesigned. Gate 3 was not started. No live migration was applied. No commit.

Date: 2026-09-26. Branch `medcaregpt-platform-20260922`. HEAD `84354f8af1c881dc0c7b1ec492088aa836b1834f`.

## What this batch changed

Application writes no longer treat a service-role client plus a caller-supplied account UUID as authorization. `authorizeAccountAccess` loads `profiles` by the authenticated user id, checks `account_role`, and returns that profile's `account_id`. The requested account is only a match check.

The existing `whatsmedi_journeys` / `whatsmedi_journey_steps` model and the SQL state machine were extended. No second journey table was created.

## Migration created, not applied to live Supabase

`supabase/migrations/20260926140000_whatsmedi_journey_attribution.sql`

- `whatsmedi_journeys.created_by` (backfilled from `owner_user_id`, then NOT NULL)
- before-insert trigger keeps `created_by` when a later transition changes `owner_user_id`
- `whatsmedi_journey_steps.step_type`, `status`, `sequence`, `assigned_user_id`
- unique `(journey_id, sequence)`

Local PGlite tests execute this file. Live Supabase does not have it. Do not replay migrations `20260926120000` through `20260926123000`.

## Verification

Targeted command, final run: **9 files, 65 tests passed, 0 failed.** `batch2a-targeted.log`.

`npm run typecheck`: **PASS**, exit 0. `batch2a-typecheck.log`.

`npm run build`: **PASS**, exit 0. Existing middleware and evidence-file tracing warnings remain. `batch2a-build.log`.

An earlier parallel run timed out one local reopen test at 5s and failed typecheck on two call sites. Those were corrected. The isolated rerun above is the result that counts. Full regression was not run.

## Persistence

Local PostgreSQL/PGlite read-back of journey, creator, step type, status, sequence, invalid transition, replay, and cross-account denial: passed.

Live read-back of this batch: **NOT YET PROVEN.**
