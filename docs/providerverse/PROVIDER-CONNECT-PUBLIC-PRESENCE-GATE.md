# Provider Connect: public presence release gate
Date: 2026-12-18

Existing authority: providerActivationStatus (account-scoped, owner-bound). Do not read private_presence_path in public clients. Existing activation SQL prevents public listing; verification alone does not publish a profile.

This increment adds a private preview and status projection only. No public route, public badge, QR generator, publication writes, data export, or messaging transport changes.

Next gated increment: design a minimal public-field projection (explicit provider consent, qualified reviewer approval, active status and revocation), stable public identifier independent of private account/record IDs, server-authorized public reads, cache revocation policy, and local QR encoding of the validated canonical HTTPS public URL. A public profile and patient-connect QR must not be confused with official government credential verification. No personal contact details may be published by default. No EMR, CMS, billing, or clinical records.

Required tests: unverified, suspended, paused, cross-tenant, revoked, stale cache, malformed URL, private-route leakage, QR round-trip, and publication audit evidence. No live deployment or migration without explicit release approval.
