# Supabase consolidation review — 2026-11-02

Source: `tyaittqixrzufrqbppqb` (read-only)
Destination: `kcwfjvyjpypysxqznqnc` (development synthetic)

## Result

No data migration was executed. The connected Supabase management surface provides read-only inspection and SQL/migration operations, but no authorized encrypted backup/export artifact or identity-mapping mechanism. Source Auth users and healthcare/contact rows therefore remain untouched.

## Schema reconciliation

The detailed table-level ledger is maintained in
[`SUPABASE-CONSOLIDATION-LEDGER.csv`](./SUPABASE-CONSOLIDATION-LEDGER.csv).
Checksums are intentionally withheld for protected identity, health,
prescription, credential and WACRM-linked records; row counts alone are not
treated as migration evidence.

| Capability | Source rows | Destination rows | Disposition |
|---|---:|---:|---|
| Gate 5 supply slots | 6 | 0 | Schema already present; data held pending backup/provenance approval |
| Marketplace offerings | 6 | 0 | Schema already present; data held |
| Marketplace matches | 5 | 0 | Corrected account-safe schema present; data held |
| Provider requests | 2 | 0 | Corrected account-safe schema present; data held |
| Appointments | 5 | 0 | Schema present; no row transfer |
| Follow-ups | 5 | 0 | Schema present; no row transfer |
| Action executions | 7 | 0 | Schema present; no row transfer |
| Provider organisations/clinics/providers | 13/13/13 | 0/0/0 | Source records not copied; identity and verification mapping required |
| Health events | 95 | 0 | Healthcare records excluded |
| Person identities/memberships | 27/27 | 0/0 | Auth/person mapping not authorized |
| Pharmacy intake/documents | 32/11 | 0/0 | Sensitive records excluded |
| AI audit | 313 | 0 | Audit history retained source-side; no cross-project copy |
| WACRM-linked integration/pharmacy mappings | 33/33 | 0/0 | Operational dependency explicitly excluded |

Source has 91 public tables; destination has the independent WhatsMedi schema plus corrected Gate 5 objects. Source migration history includes the original Gate 5, provider activation, pharmacy intake, CareCircle and transaction bridge migrations. Destination already contains the compatible independent migrations through Gate 5 account-safe correction.

Storage reconciliation is read-only: source has five buckets (`avatars`,
`chat-media`, `flow-media`, `provider-credentials-private`,
`whatsmedi-prescriptions`); destination has the first three only. The two
private source buckets are intentionally held because no authorized encrypted
backup or document/identity mapping is available.

## Security findings

Both projects have RLS enabled. The source security advisor reports legacy `SECURITY DEFINER`/no-policy findings, including WACRM-linked and historical CRM functions. Those objects were not copied. Destination Gate 5 RPCs remain restricted to the server service boundary; no destination security changes were made during this review.

## Blockers

1. Authorized encrypted source backup/export is unavailable.
2. No approved source-to-destination identity mapping or consent authorization exists for copying Auth/person/healthcare rows.
3. Source contains WACRM-linked and sensitive pharmacy records that must remain excluded.

No source mutation, destination data write, Auth migration, production change or WACRM connection occurred.

## Verification update (2026-11-02)

- Independent boundary scan: PASS (`npm run test:independence`; 791 source files checked, tests/fixtures excluded).
- Local synthetic Gate 5/provider workflow regression: PASS (`NEXT_PUBLIC_SUPABASE_URL=http://localhost:54321 npx vitest run src/whatsmedi/carenetwork/gate5.test.ts src/whatsmedi/carenetwork/provider-workflow-execution.test.ts`; 2 files, 28 tests).
- Hosted migration/data transfer: NOT RUN. The backup/export and identity/consent mapping blockers above remain in force.

