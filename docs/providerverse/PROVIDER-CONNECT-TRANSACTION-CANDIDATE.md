# Private publication transaction candidate — 18 December 2026

Candidate only. The SQL lives outside supabase/migrations so it cannot be picked up by migration replay or deployment. Do not execute on a hosted database. No public read, QR issue, or listing-enablement operation exists.

- Uses the existing canonical provider, activation, account membership and audit records.
- Owner saves a new revision, explicitly consents, independent account owner/admin approves the same revision. This mirrors the current reviewer role contract; a release must confirm reviewer qualification and authorization.
- Owner may withdraw even after expiry or suspension. Revision changes invalidate consent and approval.
- Row locking, invoker rights, restricted grants, RLS and private-only responses preserve the current authority boundary.
- Integration tests exercise the exact SQL against a minimal disposable PGlite schema, not production. The fixture models required columns, not the complete canonical migration chain.

Remaining before public release: reconcile the hard public-listing lock with an explicitly approved publication authority model; implement authenticated server endpoints, durable command idempotency for network retries, audit/readback under concurrent operations, role qualification, profile/credential invalidation, and a minimal public read with no-store plus revocation. Validate against complete migrations and isolated provider acceptance before publishing. Only then issue QR and downloadable cards from the verified public destination.
