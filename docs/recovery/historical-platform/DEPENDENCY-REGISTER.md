# Dependency-ordered remediation register

| Order | Deliverable | Depends on | Owner / due | Exit evidence / approval boundary |
|---|---|---|---|
| 1 | Recover signed G1–G6 and immutable source/provenance; appoint reviewers | Read-only inventory | Programme owner UNASSIGNED / UNASSIGNED | Signed records or explicit unresolved verdict; preserve originals |
| 2 | Resolve upload/document ownership, tenant routing, durable events/audit ordering | Canonical contract agreement, source review | Engineering/security UNASSIGNED / UNASSIGNED | Explicit application-code approval first; independent isolated adversarial E2E |
| 3 | Assemble unified non-production candidate and migration compatibility | 1–2 | Integration lead UNASSIGNED / UNASSIGNED | Reviewed PR/source manifest; merge/schema work requires approval |
| 4 | Exact-SHA verification, hosted parity and recovery | 3; approved isolated/hosted targets | QA/security/operations UNASSIGNED / UNASSIGNED | Type/lint/build/unit/integration/E2E, JWT/Storage, onboarding/actions, backup/restore; production operations require approval |
| 5 | Independent gates → Pharmacy track → release → real-user pilot | 1–4 and genuine-provider authorization | Programme/commercial/clinical owners UNASSIGNED / UNASSIGNED | Separate signed decisions, operational stop criteria and genuine outcomes |

Evidence collection is parallelizable in principle but no delegated agents or live execution are authorized by this register.
