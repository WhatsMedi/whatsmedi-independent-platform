# Gate 5 cross-account relationship review

Status: local approval evidence ready; hosted development migration pending application.

## Ownership model

- `whatsmedi_marketplace_matches.account_id` is the seeker account.
- `whatsmedi_marketplace_matches.provider_account_id` is derived from the matched offering and owns the provider slot/offering.
- `whatsmedi_provider_requests.account_id` is the seeker account.
- `whatsmedi_provider_requests.provider_account_id` is derived from the provider record and owns the provider decision boundary.
- Person, consent, appointment and action-execution records remain seeker-account scoped.

The client never supplies a trusted provider account. The Gate 5 trigger functions derive it from the referenced provider/offering/service and reject mismatches. Composite foreign keys keep each resource attached to its owning account. Provider inbox and decision RPCs authorize against `provider_account_id`; seeker consent and person checks remain against the seeker `account_id`.

## Security controls

- Trigger helpers use `SECURITY DEFINER` with `search_path = pg_catalog, public, pg_temp` and execute is revoked from `public`, `anon`, `authenticated` and `service_role`; only the existing service boundary may invoke them.
- Marketplace matching requires the existing service boundary, operator authorization, active consent and supply consent.
- Provider decision requires provider-account ownership, provider ownership/verification, seeker consent, a finalized governed action, optimistic versioning, valid transitions, evidence and idempotency.
- Provider inbox joins provider-owned slots while independently checking seeker identity and consent.

## Local evidence

- Gate 5 PGlite: 19/19 passed, including positive cross-account matching, forged account/provider, wrong tenant, revoked consent, capacity, expiry, replay/idempotency and invalid transition cases.
- Seeker/provider workflow regression: 20/20 passed.
- TypeScript: passed (`npx tsc --noEmit --incremental false`).
- Zero-WACRM runtime scan: passed (791 source files; tests/fixtures excluded).

## Hosted status

The approved development migration chain is now applied to Supabase project `kcwfjvyjpypysxqznqnc` as migrations `20261101124412_whatsmedi_gate5_supply` and `20261101124527_whatsmedi_gate5_account_safe`. The four Gate 5 tables exist with RLS enabled, and `whatsmedi_marketplace_match`, `whatsmedi_provider_inbox` and `whatsmedi_provider_decide` are executable only by `service_role` (`anon` and `authenticated` execution are false). The tables intentionally have no direct client policies; writes remain behind the governed server boundary.

No synthetic Auth users, tenant memberships or request rows were created in this turn because the canonical repository has no approved server credential configured and the connected Supabase management surface does not provision Auth identities. Therefore no real request ID, provider decision, audit row or follow-up persistence claim is made. The remaining owner-side prerequisite is a development-only Auth provisioning credential/session, after which the existing API can run the real E2E without bypassing RLS.

