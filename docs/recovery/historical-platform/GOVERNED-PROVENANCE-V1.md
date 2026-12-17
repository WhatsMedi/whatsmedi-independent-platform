# Governed provenance v1

`GovernedProvenanceLedger` stores a metadata-only append-only event envelope: source event, tenant, authenticated actor and role, consent reference, transaction and correlation identifiers, schema version, action, timestamp, prior-event link and payload digest. It intentionally excludes raw patient details and message bodies.

Corrections are new `correction` events that name the original event and a reason. Historical evidence is never updated or deleted. Each tenant chain uses deterministic canonical JSON and SHA-256 over the event envelope, prior hash, correction link and reason. Verification reports `BROKEN_CHAIN` for a changed, missing or reordered event.

`effective()` reconstructs the latest authorised correction for an original event without changing that original record. A checkpoint may record an opaque external-reference identifier and current chain head; this local implementation deliberately reports `anchoredExternally: false` because it does not contact or verify an independent anchor. Privacy/consent withdrawal requests are durable `requested_review` metadata, not deletion or redaction commands.

Retention policy records are versioned by tenant/category/jurisdiction but specify only a review time; this implementation invents no legal period and never deletes clinical records. Holds prevent review. An eligible review records `reviewed_no_delete`; deletion requires separately approved legal and operational authority.

Hash chaining detects local changes, omissions and reordering. It does not stop a privileged administrator from replacing both events and hashes. Production use therefore requires independently anchored checkpoints, protected backups, access controls and an approved retention/privacy program.

## F03.0 canonical transaction lineage boundary

The canonical SQLite care repository now accepts optional server-resolved `GovernedTransactionLineage` `v1` with its authorised transaction context. It writes this envelope to `care_transaction_lineage` and links the exact audit event in `care_audit_lineage` within the same SQLite transaction as the canonical request and `care_audit_events` entry. Invalid correlation or malformed metadata references fail the transaction; existing records without this envelope stay legacy/unverified and are not backfilled.

The persisted context includes the canonical tenant, actor, role and server decision timestamp plus metadata references: consent and policy versions, optional MedCareGPT proposal, source-event fingerprint, authorisation decision and canonical correlation. It excludes patient details, message bodies and clinical payload. This boundary does not prove that a caller resolved references on the server and does not project to the governed ledger. F03.1 must wire authenticated emitters to authoritative consent, policy and proposal services and fail closed before canonical commit.

## F03.1 authenticated emitters

The direct Laboratory selection harness verifies one server-created booking through the existing outbox and projection worker. MedCareGPT proposal confirmation can additionally receive a composition-root `ProposalConfirmationLineageResolver`. It runs only after trusted-session authentication and a durable `medcare_agent_proposals` lookup. It must return current server-owned consent, policy and authorisation references and is bound to the persisted proposal ID, stored source-event fingerprint and canonical `care:<requestId>` correlation. A missing or contradictory result is denied before Health OS starts its atomic transaction.

The resulting canonical care request, correlated audit, immutable lineage and `pending_projection` outbox record commit together. Projection is then independently claimed, appended, chain-verified and fence-acknowledged by the existing worker. Proposal confirmation is not provider approval or execution authority. The local browser gateway deliberately remains discovery-only and exposes no `/seeker/confirm` booking route; browser confirmation is therefore not evidence for this emitter. Provider Assistant, fulfilment, CRM and follow-up event writers are not yet governed-provenance emitters.
