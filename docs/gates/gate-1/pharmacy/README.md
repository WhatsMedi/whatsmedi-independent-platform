# WhatsMedi Pharmacy Gate 1

Status: **LOCAL CERTIFIED — persistent domain acceptance; HOSTED CERTIFICATION PENDING**. The continuous programme has proceeded through independent local Gates 2–8 work. See [the programme report](../../pharmacy-programme/REPORT.md).

The persistent-domain evidence is [the continuation closure](evidence/continuation-20261007/CLOSURE.md). Prior assessments and logs remain intact. The latest command authorises continuous safe local development while hosted approvals are accumulated separately.

Read [the gap matrix](GAP-MATRIX.md) and [the closure assessment](GATE-1-PHARMACY-CLOSURE.md). Existing Gate 1–7 reports retain their historical meaning; none were rewritten to claim Pharmacy coverage.

The framework-independent domain code is in `src/whatsmedi/pharmacy/`. Original contracts/services remain intact. `persistent-service.ts` adds a session-verified PostgreSQL boundary. The G1 migration supplies durable aggregates and canonical provider/Person/contact/conversation, Health OS, audit and command receipts. G1 SQL remains unchanged. Later programme extensions add application, file, job, attribution and patient-controlled family workflows. Only isolated local fixtures received schema changes. No hosted migration, production write, commit, push or deployment occurred.

Reproduce domain proof with `npx vitest run --config vitest.pharmacy-isolated.config.ts`. Reproduce foundation regressions with `npx vitest run --config vitest.pharmacy-regression.config.ts` and the previously existing safe suite with `npx vitest run --config vitest.gate7-safe.config.ts`. These configurations use synthetic credentials and block external fetch. Never use the default integration configuration against an unapproved target.

The initial test-only in-memory adapter remains a domain specification. The new integration suite executes actual PostgreSQL functions, persists to disk, releases the writer and reads from an independent Node process. Actual authenticated SQL roles exercise RLS and denied writes. Auth session transport is a fixture; hosted JWT/PostgREST, physical Rx storage, browser E2E and production deployment are later-Gate proof, not claims made by G1.
