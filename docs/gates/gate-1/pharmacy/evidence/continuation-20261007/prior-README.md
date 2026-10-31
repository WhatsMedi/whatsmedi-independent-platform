# WhatsMedi Pharmacy Gate 1

Status: **BLOCKED**. Domain extension is implemented and tested; Pharmacy G1 acceptance is incomplete. No Gate 2 work is authorized by this run.

Read [the gap matrix](GAP-MATRIX.md) and [the closure assessment](GATE-1-PHARMACY-CLOSURE.md). Existing Gate 1–7 reports retain their historical meaning; none were rewritten to claim Pharmacy coverage.

The added framework-independent domain code is in `src/whatsmedi/pharmacy/`. It references canonical Person IDs and defines explicit policy and atomic repository ports. Only tests provide port implementations. There is no runtime factory, route, second CRM, new database, migration execution, production write, commit, push, or deployment.

Reproduce domain proof with `npx vitest run --config vitest.pharmacy-isolated.config.ts`. Reproduce foundation regressions with `npx vitest run --config vitest.pharmacy-regression.config.ts` and the previously existing safe suite with `npx vitest run --config vitest.gate7-safe.config.ts`. These configurations use synthetic credentials and block external fetch. Never use the default integration configuration against an unapproved target.

The test-only repository serializes concurrent commands, copies state before mutation, commits receipts/audit atomically and rolls back on exceptions. This proves service requirements against that adapter, not production SQL transactions, RLS, private object storage, or runtime identity verification.
