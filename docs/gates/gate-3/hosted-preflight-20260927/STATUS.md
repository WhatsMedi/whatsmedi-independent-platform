# Hosted preflight stopped — UNCERTAIN

2026-09-27. Gate 3 remains IN PROGRESS. No SAFE_TO_APPLY conclusion.

Project listing verified linked `tyaittqixrzufrqbppqb`, WhatsMedi's Project, ap-southeast-1, ACTIVE_HEALTHY. Migration source SHA256 remains 30737BD753D559B2BA52AB35CA125E67FF34FD360CE37CC1D7C777236B7C2F72.

The proposed db query command initially failed because this CLI requires --linked alongside --project-ref. Retried with --linked and the reviewed SELECT-only hosted-precheck.sql. It succeeded, but printed `Initialising login role...`. The persisted catalog.json contains only the returned absence check: ledger, record_rpc and snapshot_rpc are null. This is insufficient to verify migration history, all objects, policies, grants or readiness.

Subsequent investigation found the passwordless CLI connection mechanism can create/alter a temporary database login role. This conflicts with the user's strict prohibition on hosted CREATE/ALTER before authorization. The connection behavior should have been verified before execution. No additional hosted calls were made after discovering this. Exact authentication-state changes have not been inspected and must not be represented as absent. No Gate 3 migration, application-data mutation, migration-history repair, synthetic fixture creation or cleanup was submitted.

Reference: https://github.com/supabase/cli/issues/5091 documents the same initialization path and ALTER ROLE side effect; https://github.com/supabase/cli/issues/6236 describes the temporary login-role path. These corroborate the observed CLI message but do not independently prove the exact changes in this project.

Stopped for human review of this unexpected authorization-boundary crossing. Resume only through a verified non-mutating connection mechanism; do not run the passwordless CLI query path again under read-only authorization. Do not revoke/drop/change the temporary role as an unapproved cleanup action. No secrets were printed or stored. No tests repeated, no stage/commit/push, no Gate 4 work.
