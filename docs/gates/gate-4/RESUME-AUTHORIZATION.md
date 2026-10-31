# Single scoped resume action — NOT EXECUTED

Gate 4 hosted run `gate4-20260927` stopped after 28 passed assertions because its expired-consent fixture set expiry to 2020 while leaving grant time in 2026, violating the existing `expires_at > granted_at` constraint. The original runner retained a generic database error; the constraint and attempted values identify the fixture defect. The local fixture now sets grant time to 2019 and expiry to 2020. No production constraint was changed.

Both approved actors were automatically banned/password-rotated when the runner exited, then fully retired during approved cleanup. Reactivation was not listed in the original hosted plan. Request one authorization to resume the same bounded run by temporarily reactivating only:

- `37924eb6-15d5-446f-8532-2c2338b98f21` / `gate4-20260927-provider@example.invalid` / account `872c3961-9ea5-4f28-b9a6-21e52965218f`.
- `5bed9bf2-a503-4820-ba8c-82172b7dda45` / `gate4-20260927-outsider@example.invalid` / account `505f9ccb-0cfd-44af-b391-169b05faaf09`.

Exact additional operations: Supabase Auth Admin `PUT /auth/v1/admin/users/{approved-id}` with `ban_duration: none` and a fresh in-memory disposable password; restore only their original synthetic account profile roles for certification; temporarily reactivate only the manifest-owned provider/service and required synthetic consents; recreate the deleted inert synthetic channel configuration and remaining run-owned inbound fixtures. Preserve the two existing terminal executions and all immutable history. No new Auth actor, account, migration, schema/privilege change, real message or provider transaction.

Resume the remaining expired/missing/purpose consent, ordinary-role RLS/CRM denial, forged capability/direct execution, immutable history, independent authenticated child read-back and bounded failure/atomicity checks. Revalidate the positive slice. Cumulative original limits remain 50 messages and 20 execution attempts: 10 messages and 2 executions already used, leaving at most 40 additional messages and 18 additional execution attempts. Do not reset those budgets.

Immediately before resuming, verify identities/manifest, schema/history/hash, retirement state and unrelated fingerprints again. Do NOT rerun `apply-authorized-migration.ps1`: migration 20260927110000 is already applied and verified, with 52 total history entries. The original core harness rejects `STOPPED_RETIRED` manifests and must not be rerun by changing the state to PRE_MUTATION.

At completion or failure, ban both actors again, rotate/discard passwords, invalidate sessions/refresh tokens, downgrade profiles to viewer, revoke synthetic consents, retire provider/service and remove only manifest-owned disposable messages/configuration. Preserve immutable history and compare unrelated fingerprints. Then run final regression/typecheck/build and retain the original failed-run evidence alongside subsequent actual results. No staging, commit, push or Gate 5 work.
