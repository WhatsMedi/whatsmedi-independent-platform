# Canonical contract ownership

| Contract | Authority | Required invariant |
|---|---|---|
| Tenant/account, contact/conversation, WABA | WACRM | Server-authenticated account and number routing; no client role authority |
| Person, relationship, purpose consent, Health Context/Orbit | Health OS | Canonical person/account, scope, grant version, revocation and source attribution |
| Interpretation, Next candidate, workforce plan | MedCareGPT | Provenance and policy requirements; executionAuthorized false until governed executor |
| Provider/service/availability, request/transaction/outcome | Health OS/CareNetwork | Verified principal, scope/expiry, legal transition/version, uncertainty reconciliation |
| Operational integration event | WACRM infrastructure with domain adapter | Signed issuer-to-tenant mapping, event ID/version, payload digest, correlation and atomic receipt |
| Audit, execution receipt, follow-up | Owning domain with reusable audit infrastructure | Durable attribution; audit failure cannot silently establish successful regulated action |

Preserve existing identifiers and module contracts; schema/API changes require explicit approval. Exact accepted schema versions and backward-compatibility matrix are pending single-candidate verification. Prescription bytes/medicine details are excluded from generic CRM timeline integration notes.
