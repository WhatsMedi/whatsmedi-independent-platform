# Candidate publication HTTP API

Development-only endpoint: /api/provider/publication. Requires an authenticated browser session, owner/admin membership, rate limiting, account-scoped resource reads and same-origin JSON commands. The feature is off by default and hard-disabled for production builds, even if WHATSMEDI_ENABLE_PUBLICATION_CANDIDATE=true.

GET accepts exactly one providerId query parameter; POST accepts providerId, action, expectedRevision and displayName for save only. The providerId is a resource selector, never an authority claim. Account and acting identity come from the session; the candidate SQL rechecks provider ownership and independent review. Allowed actions: save, consent, approve, withdraw. No publish action.

Responses are private/no-store and allowlist fields only. The SQL remains outside deployable migrations. An ambiguous response or a stale revision requires fresh GET reconciliation; automatic retries are prohibited until durable command-key idempotency is implemented. Role qualification, full migration chain tests, concurrency and end-to-end browser acceptance remain release gates.

No hosted changes, public website, QR issue or real publication in this increment.
