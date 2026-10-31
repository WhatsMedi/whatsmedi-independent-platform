# Gate 2 Batch 2D — integrated closure run

Date: 2026-09-26. Tree: `C:\Users\pc\WhatsMedi\wacrm`. No commit. No schema change. No migration applied. Gate 1 evidence was not modified. Gate 3 was not started.

Batches 2A, 2B, and 2C were not rebuilt. This batch adds one integrated synthetic loop and re-runs the repository suite.

## Integrated proof

`src/whatsmedi/operations/batch2d-integration.test.ts` uses `signupProvider`, `operate`, and `resolveProviderExperience` on live Supabase. Prefix `gate2-b2d-muigoizy391`. Emails `*@example.invalid`. No OTP, WhatsApp send, or external booking.

Command:

```
npx vitest run src/whatsmedi/operations/batch2d-integration.test.ts --reporter=verbose
```

Started 19:34:48 local. Exit 0. Log: `batch2d-vitest.log`.

```
Test Files  1 passed (1)
     Tests  1 passed (1)
  Duration  19.34s
```

`batch2d-integration.json` result `PASS`. Cleanup errors `[]`.

Independent PostgREST process, `batch2d-independent-readback.json` at 14:04:56Z, host `tyaittqixrzufrqbppqb.supabase.co`, `pass: true`:

| Link | Result |
| --- | --- |
| Journey | same account, person, owner, service; state `OUTCOME_RECORDED` |
| Service | same account, provider, clinic |
| Provider | that user |
| Appointment | that provider and journey; status `completed`; `bookingState=pending`; `externalConfirmation=false` |
| Outcome | that journey and appointment; status `recorded`; actor matches; `externalConfirmation=false` |
| Digital clinic | CRM and CareDesk `active` |
| Steps | at least 8 |
| Audit | outcome correlation points at the outcome id |
| Anon | HTTP 401 |

Denied in the same run: unknown channel, unauthenticated actor, caller-supplied account id, service client without an authorization grant, unverified mobile, viewer workspace (`permission_denied`), viewer below agent, missing phone, missing consent, outsider journey (`Journey outside account`), outsider workspace (`workspace_not_provisioned`), illegal `CLOSED` jump, unknown service, terminal `INTAKE` after close with step count `10->10`. Signup, entry, and outcome replays returned the same ids. Communication stayed `queued` with `message_id` null.

## Full regression

```
npx vitest run --reporter=json --outputFile=docs/gates/gate-2/evidence-20260926/batch2d-full-regression.json
```

Exit 0. About 101s. Summary: `batch2d-regression-summary.json`.

| Count | Result |
| --- | --- |
| Test files | 159 passed, 0 failed |
| Tests | 1320 passed, 0 failed, 0 skipped |

Gate 2 paths under `src/whatsmedi/operations`, `provider-experience`, and `crm`, taken from that same run (`batch2d-targeted-summary.json`): 23 files, 83 tests, 0 failed. That includes Batch 2B, 2C, and 2D live tests.

No Gate 2 failure and no pre-existing failure in this run. The 2026-09-26 afternoon `PGRST202` failures in `BATCH-2-REPORT.md` are superseded.

## Typecheck and build

`npm run typecheck` exit 0. `batch2d-typecheck.log`.

`npm run build` exit 0. Next.js 16.3.5 compiled, TypeScript finished, 72/72 static pages. Existing warnings only. `batch2d-build.log`.

## Safety

Live schema changed: no. Migrations applied: no. Migration history changed: no. Real OTP, WhatsApp, and provider transactions: no.
