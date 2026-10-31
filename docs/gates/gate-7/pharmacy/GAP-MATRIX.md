# Pharmacy Gate 7 — Production gap matrix

Updated 2026-10-08. **LOCAL IMPLEMENTATION COMPLETE / PRODUCTION CERTIFICATION PENDING**.

| Requirement           | Local implementation/proof                                                                                                                                                      | Remaining certification                                                                                                                   |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Production capability | Synthetic production build, CI workflow, host routing, health/readiness, scheduler boundary, durable outbox leases/retries, redacted errors and operational recovery procedure. | Approved hosted migrations, immutable preview/production release, HTTPS/domains, dependencies, alerts, restart and actual backup/restore. |
| Evidence              | Local build/typecheck/scoped lint and preserved safe/prior regressions; historical deployment evidence retained without recertifying the new release.                           | Hosted or real proof is not inferred from local results.                                                                                  |

See the [programme report](../../pharmacy-programme/REPORT.md), [approval queue](../../pharmacy-programme/APPROVAL-QUEUE.md), and [evidence index](evidence/README.md). No gate checkpoint caused a pause in independent local development. Previous Core and Pharmacy evidence is preserved.
