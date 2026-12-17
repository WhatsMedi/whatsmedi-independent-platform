# Integration gap analysis

| Inspection | Finding | Independent verification |
|---|---|---|
| Branch ancestry | main→platform: 47 ahead/0 behind; platform→bridge diverges 47/21; integration branch adds two planning documents only | Git comparison executed; runtime integration UNVERIFIED |
| Shared code coexistence | WACRM webhook calls signed Gate 4/5 and identity/consent/governed runtime; Health OS and CareNetwork modules present | Static source only; one deployable candidate UNVERIFIED |
| Prescription bridge | Fix branch adds signed upload-grant verifier; its own comment says customer identity must be bound separately | Issuer/session/customer binding and attachment E2E UNVERIFIED |
| Delivery/idempotency | Existing review calls for durable claim/outbox, retries, event ordering and audit uniqueness | Current review findings require exact-remediation-source testing |
| Routing | Single configured integration account is pilot-specific | Multi-provider signed tenant routing UNVERIFIED |
| Shared CRM neutrality | Local healthcare-specific shared guards and vertical routes coexist with generic CRM | Adapter ownership review required; no refactor performed |
| Migration compatibility | Historical 60/60 G7 parity does not include later Pharmacy/bridge SQL | Dry-run/recovery and ordered candidate migration proof pending |
| Production | Historical G7 export is distinct from dirty source and divergent bridge | Current artifact/schema/dependency parity UNVERIFIED |

Dependency order: preserve/hash source and appoint reviewers → authenticated upload/ownership and event authority remediation → reviewed unified non-production candidate and schema compatibility → exact-SHA type/lint/build/tests plus isolated and approved hosted security/onboarding/action E2E → independent universal/stakeholder adjudication → separate release authorization → authorized real pilot. Application remediation, migration, merge and deployment each require explicit approval.
