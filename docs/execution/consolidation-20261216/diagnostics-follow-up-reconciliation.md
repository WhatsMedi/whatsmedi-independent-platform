# Diagnostics follow-up consent reconciliation — 2026-12-16

Historical SQLite cross-tenant diagnostic contract requires request-bound consent, correct recipient, expiry, revocation, persisted state and idempotent delivery. The canonical ClosedLoopRecovery and CareEpisodeJourney are explicitly offline/in-memory and have no live messaging authority. Existing preparation verified episode consent, but decision resolution did not recheck it.

This change restricts synthetic follow-up preparation and decision to the original episode seeker account and user; checks exact opportunity binding, rejects unknown IDs or conflicting replays, and rechecks current episode version, readiness and consent before resolving. Regression tests cover consent withdrawal between preparation and decision, no decision audit on denial, provider preparation denial and unknown IDs. A missing in-memory binding fails closed. Fresh CI required.

This does not implement durable request-specific follow-up grants, report-release proof, sample collection, worker outbox, clinical outcome verification or transactional consent enforcement. No messages, database writes to hosted environments, route changes or provider activation. Existing offline adapter is not a production authorization boundary. Durable recipient and consent checks must occur atomically at send time before live delivery is enabled. Vendor excluded.
