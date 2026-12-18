# G7 — Production, Reliability & Scale

Definition: CREATED governance contract; original gate acceptance and evidence remain unchanged.

## Scope and objectives

Immutable build/deploy identity; migration/schema parity; monitoring; bounded capacity; restart recovery; recoverable retained backup and restore rehearsal.

## Entry criteria and dependencies

G1 contracts and relevant preceding gate evidence. G7 may collect isolated evidence while earlier gaps remain open; collection is not closure or permission for production. G6 controls and G7 operational readiness must hold before a G8 pilot. Gate 5 genuine supply remains a prerequisite for real-world acceptance.

## Mandatory capabilities and technical contracts

Immutable build/deploy identity; migration/schema parity; monitoring; bounded capacity; restart recovery; recoverable retained backup and restore rehearsal. Every persisted object carries canonical account/person/provider identifiers as appropriate; events carry correlation, source, version, idempotency and attribution. Authority remains in Health OS, communication infrastructure in WACRM, intelligence proposals in MedCareGPT. No stakeholder payload may redefine shared authorization.

## Acceptance tests

Execute the complete scoped workflow on one immutable candidate; independently read durable state after execution, assert tenant/provider isolation and result/audit agreement, preserve exact commands, logs, timestamps, configuration classification and source/deployment manifest. Historical supporting evidence is indexed in the master ledger; existing filenames do not establish acceptance.

## Negative and security tests

Wrong production target; migration mismatch; dependency outage; failed health/startup; saturation; unusable backup; rollback incompatibility. Record failure and recovery; distinguish mocked transport, synthetic subjects, live integrations and genuine outcomes.

## Required evidence

Versioned contract/checklist; named owner; immutable SHA and manifest; environment/deployment ID; exact build/type/lint/test commands and results; migration compatibility; original-byte artifact hashes; review and cleanup records; exceptions with owner, expiry and compensating controls; signed decision digest.

## Independent reviewer

A named reviewer independent of implementation, appointed by the programme owner; G6 also requires security/privacy/clinical reviewers, G7 operations reviewer, G8 authorized provider and pilot reviewer. Assignment is pending; this document is not their signature.

## Exit criteria, decision and exceptions

All mandatory criteria must have attributable evidence and independent sign-off. Allowed evidence verdicts: PASS, CONDITIONAL, FAIL, UNVERIFIED. CONDITIONAL requires bounded exception and explicit acceptance; missing signer/source is UNVERIFIED. Emit only UNIVERSAL_GATE_ACCEPTED for a universal decision; never infer stakeholder or release approval.

Historical programme status: **CLOSED_WITH_EXPLICIT_BACKUP_RISK_WAIVER (2026-10-06)**. Current independent candidate verification: **UNVERIFIED**. 733 exported blobs tied to recorded deployment; native commit metadata absent. Backup recoverability waived, not PASS. Current release parity and WhatsApp credential operability remain unverified; Meta was disabled in recorded smoke.

[Master ledger](../evidence/universal/ledger.json) · [Status matrix](../programme-control/MASTER-STATUS-MATRIX.md)

## Master technical scope reference

[Master Technical Blueprint](../MASTER-TECHNICAL-BLUEPRINT.md) maps the current draft technical scope. Detailed October 11 source reconciliation remains BLOCKED; this cross-reference does not expand historical acceptance or certify implementation.
