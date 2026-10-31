# Gate 2 Batch 2 implementation contract

Gate 1 is CLOSED and immutable. Gate 2 remains IN PROGRESS. No Gate 3 work or commits.

Baseline: BATCH-1-REPORT.md, its 36-capability matrix, and the expanded matrix printed before Batch 2 edits.

## Additional prerequisites represented explicitly

- Account ownership uses accounts.owner_user_id; membership and role use profiles.account_id/account_role. Authenticated identity precedes account selection. CRM keys additionally require a current role-bearing creator; session callers use verified Supabase identity. Body account IDs are only consistency checks.
- Mobile verification comes from Supabase Auth's confirmed phone, never a client assertion. Test fixtures may be administratively confirmed and must be identified as synthetic; this does not prove external SMS delivery.
- Provider, canonical person, organisation, clinic and account are distinct records. Provider/clinic membership is explicit. First-clinic provisioning is atomic and replay protected.
- Consent capture records purpose, channel, evidence reference and capturing actor. Existing canonical authorization grants remain the enforcement source. Relationships alone confer no permission.
- Commands carry an idempotency key bound to actor/account/operation/payload. Conflicting replays reject. State, operational side effects, timeline and audit commit together.
- Communications retain an explicit queued/sent/failed distinction and reference the canonical WACRM message. An uncertain send is not automatically retried. External sends stay mocked in evidence runs.
- Pipeline is separate from journey state; no pipeline or family capability becomes proven merely because these spines operate.

## Operational acceptance

Spine A: canonical identity and CRM entry; explicit consent; need; durable definition/instance/step/task; enforced state machine; operational provider/service selection; pending appointment; attributable action result; communication; owned follow-up; outcome; timeline/audit; fresh-runtime Patient 360 reconstruction.

Spine B: authenticated signup and verified-mobile boundary; canonical identity; existing owned account; organisation/clinic/provider membership; Digital Clinic with CRM and CareDesk activation; trial entitlement; service configuration usable by Spine A. Provisioning is a transaction and repeat requests cannot duplicate records.

Test production services against SQL persistence, authorization failures, consent revocation, invalid transitions, payload-conflicting and identical replays, transaction rollback, reopen/read-back and synthetic cleanup. Live Supabase evidence is distinct from local PostgreSQL evidence. No capability is E2E PROVEN solely from code or mocks.
