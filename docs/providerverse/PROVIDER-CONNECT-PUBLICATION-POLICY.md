# Provider Connect — publication policy increment

This is a pure, tested policy candidate, not a public publishing service. Existing activation SQL explicitly requires public_listing_enabled=false. Do not weaken that constraint in this increment.

Server-side implementation requirements:
- Store minimal explicitly consented fields and exact version. No arbitrary metadata. Bind record to canonical account/provider, use an independent random public identifier, require qualified reviewer, reject self-approval.
- Atomic draft, approve, publish, revoke operations; audit and compare revisions. A change invalidates prior consent and approval. Maintain a durable history and never silently restore withdrawn listings.
- Use the canonical provider credential expiry (currently one day) at every read. No cache or stale public profile after expiry, pause, withdrawal or suspension.
- Explicit future release decision must reconcile the existing hard public-listing constraint, all approval/authority paths, and the proposed /connect/<public-id> route. No endpoint is enabled in this increment.
- Visiting card exporter may only run after a fresh authorized publication read and verified canonical HTTPS destination. QR must be encoded locally from the same destination; no third-party URL service. Test real round-trip scan and revocation. No government QR substitution.
- Required integration tests: authenticated owner and separate qualified reviewer, cross-account denial, stale revision, simultaneous revocation and read, new credential invalidation, no private fields, no public reads until enabled, rate limit, and no-store.

No EMR/CMS/HMIS expansion or changes to any production system.
