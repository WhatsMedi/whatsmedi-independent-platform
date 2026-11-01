# Gate 5 final security review (approval-ready)

Status: **prepared only; hosted DDL was not applied**.

## Provenance

- Original source: `supabase/migrations/20261003120000_whatsmedi_gate5_supply.sql`.
- Original migration SHA-256: `FD3F97B36D6068FC278F7BEA6604BB76CAD4345629B640F0AE1CAFBBFEE28A18` (matches `docs/gates/gate-5/migration-plan.json` and `migration-verification.json`).
- `419662bdf9144517536c3dc1eb5b0700ba1d7f0c326dad09b8fa964c1c489314` is a historical release-tar member hash, not the Gate 5 SQL hash; it must not be treated as an attestation of the migration contents.

## Corrections in `20261101150000_whatsmedi_gate5_account_safe.sql`

1. Adds and safely backfills `account_id` on slots and offerings; aborts if any row cannot be attributed.
2. Adds composite account-scoped foreign keys for services, people, providers, offerings, slots, matches and appointments.
3. Adds account-scoped uniqueness and lookup indexes.
4. Adds the missing `r.account_id = p_account` check before provider ownership lookup.
5. Restricts provider inbox reads to the requested account and account-matched slot.
6. Keeps service-role-only execution; browser roles receive no table or RPC privileges.
7. Preserves consent, provider ownership, version, idempotency, expiry, capacity and state-transition checks.

## Required negative tests before approval

- forged actor/provider, wrong provider, wrong person, foreign tenant;
- revoked/expired consent;
- replay with same key and conflicting payload;
- expired reservation, capacity conflict and stale version;
- invalid state transition and direct browser-role function invocation.

The original migration remains unchanged. This file is a reviewable additive correction and must be applied only after synthetic-schema inspection and explicit Supabase safety approval.
