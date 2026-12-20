# V8.2 workspace membership acceptance gates

Status: SQL review candidate; not a migration, not applied. Existing account authorization and RLS remain authoritative.

## Model
- One auth user may have explicit memberships in multiple existing accounts and roles.
- Human roles are exact assignments, not an ordinal hierarchy; AI identities stay separate.
- Approval evidence and approver are mandatory for active grants; self-approval is prohibited.
- Revocation and expiry must be read from the database on every sensitive action; workspace selection is never an authorization token.
- No automatic mapping from legacy owner/admin/agent/viewer roles to professional or platform-wide roles.
- No public schema exposure, client grants, service-role grants, or permissive RLS policies are introduced by the candidate.

## Required acceptance tests on disposable database
1. Apply the candidate against current schema; confirm foreign keys and unique tuple constraint.
2. Confirm anon/authenticated/service_role cannot access the private schema or table directly (check schema and table grants; test actual roles).
3. Confirm RLS and FORCE RLS flags are enabled; confirm no permissive policy exists.
4. Insert synthetic membership fixtures using the database owner only: same person, two accounts; distinct roles on same account; reject unknown roles and AI identities.
5. Reject duplicate user/account/role, orphan users/accounts, active row without approval, self-approval and inconsistent revocation.
6. Verify expired, suspended, revoked and unassigned rows are excluded from server selection.
7. Design and test trusted server read and grant/revoke transaction with audit evidence; verify current membership on each action; prohibit cross-account access and client privilege escalation.
8. Verify that existing legacy app workflows and data access remain unchanged, including provider, pharmacy and seeker isolation.
9. Run database security advisors, full regression tests, and generate forward migration only after review.
10. Do not enable new role switching, database access, public publication, commerce or WhatsApp routing until integration tests and approval pass.

## Rollout
Use a disposable clone first, then review the migration and an independently tested rollback plan. No changes to production RLS or the legacy single-account invariant in this increment. Existing account provisioning must be reconciled before actual multi-account access can be supported. New memberships do not grant access to existing account records.
