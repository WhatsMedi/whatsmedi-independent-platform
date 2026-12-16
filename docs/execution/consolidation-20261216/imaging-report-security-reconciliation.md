# Imaging report security reconciliation — 16 December 2026

Historical source: https://github.com/WhatsMedi/whatsmedi-platform/blob/a745db7d029b6c3f4ba15fbc8734b48214934a12/testing/integration/imaging-security-contract.test.mjs

Existing canonical components: HealthVaultService and SupabaseHealthVaultRepository; server-only snapshot RPC, private storage, account/person scoped consent guard, immutable provenance and scanner lifecycle. The existing workflow pack leaves the imaging archive/report adapter inactive.

New regression test extends the actual local PostgreSQL Health Vault suite (not a mock-only access checker). It registers a synthetic diagnostic document, checks authorized metadata read without a storage key, rejects a foreign account/person read, rejects expired and revoked consent, then reopens the database and checks revoked access again with a freshly authorized actor. Fresh CI required; no result claimed at authoring.

This checks metadata access through the existing consent guard, not the original imaging request-specific grant or report delivery. Remaining gates: verified imaging professional and branch scope, qualified release, exact booking/recipient/document/version binding, request-specific consent and grant expiry, duplicate/concurrent release prevention, durable revocation, storage delivery endpoint with per-access enforcement, audit and hosted E2E. Do not expose private storage or enable an imaging adapter until these gates are implemented and verified. No production routes, database migrations, live report access, patient records or vendor source changed.
