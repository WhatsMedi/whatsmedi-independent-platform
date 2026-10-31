# Gate 2 Batch 2C — provider self-service digital clinic

Date: 2026-09-26. Tree: `C:\Users\pc\WhatsMedi\wacrm`. No commit. No new migration. No live schema change. Gate 1 evidence was not modified. Gate 3 and Batch 2D were not started.

Canonical provider, organisation, clinic, membership, digital clinic, and 15-day trial already live in `whatsmedi_operate` (`provision`). This batch adds the signup command that puts the entry channel on that command. Channel is attribution. It does not create a second provider identity.

Synthetic users only. Prefix `gate2-b2c-muig93ji956`. Emails `*@example.invalid`. Mobile confirmation is the Supabase admin `phone_confirm` flag. No OTP, SMS, or WhatsApp send. Professional verification stays `not_verified`.

## Commands

Signup unit tests and continuous live activation:

```
npx vitest run src/whatsmedi/operations/provider-signup.test.ts src/whatsmedi/operations/batch2c-provider-activation.test.ts --reporter=verbose
```

Started 19:20:35 local. Exit 0. Log: `batch2c-vitest.log`.

```
Test Files  2 passed (2)
     Tests  6 passed (6)
  Duration  15.01s
```

An earlier attempt with a fixed email failed because that address was already registered. The recorded run uses a per-process prefix. Evidence JSON `batch2c-provider-activation.json` is `result: PASS`, `cleanup.errors: []`, `digitalClinicRemains: []`.

Affected Gate 2 regression, including the provision route and the existing live spine:

```
npx vitest run src/whatsmedi/operations/provider-signup.test.ts src/whatsmedi/operations/account-authorization.test.ts src/whatsmedi/operations/journey-foundation.test.ts src/whatsmedi/operations/routes.test.ts src/whatsmedi/operations/spines.test.ts src/whatsmedi/provider-experience/experience.test.ts src/whatsmedi/provider-experience/whatsapp-handoff.test.ts src/whatsmedi/identity src/whatsmedi/operations/live-spines.test.ts --reporter=verbose
```

Started 19:21:30 local. Exit 0. Log: `batch2c-regression.log`.

```
Test Files  11 passed (11)
     Tests  72 passed (72)
  Duration  37.31s
```

The five signup unit tests are in both commands. Unique passing tests: 73. Unique files: 12. Failed: 0. Skipped: 0.

```
npm run typecheck
```

Exit 0 after spreading the signup command into the provision payload type. Log: `batch2c-typecheck.log`.

```
npm run build
```

Exit 0. Next.js 16.3.5 compiled, TypeScript finished, 72/72 static pages. Existing warnings only: package-lock outside the repo, middleware/Edge deprecation, dynamic filesystem tracing in `src/whatsmedi/build-control/gates.ts`. Log: `batch2c-build.log`.

## Durable read-back

While the synthetic clinic still existed, the test spawned:

```
node docs/gates/gate-2/evidence-20260926/batch2c-independent-readback.mjs docs/gates/gate-2/evidence-20260926/batch2c-outcome-handoff.json
```

`batch2c-independent-readback.json` at 13:52:55Z, host `tyaittqixrzufrqbppqb.supabase.co`, `pass: true`, `trialDays: 15`, anon HTTP 401.

| Check | Result |
| --- | --- |
| Provider | one row, user and person match the handoff, mobile verified, `professional_verification=not_verified` |
| Organisation | one row, provider type `DOCTOR` |
| Clinic | one row, linked to that organisation |
| Membership | one `owner` row for that provider and clinic |
| Digital clinic | one row, CRM `active`, CareDesk `active`, `activated_at` set |
| Trial | one `digital_clinic` row, status `active`, expiry 15 days after start |
| Channel | provision command payload `channel=web`, actor matches |
| Anon | denied |

Post-cleanup read of the provider id returned count 0.

## Continuous spine

`signupProvider` then `resolveProviderExperience` on live Supabase. Every assertion in the evidence JSON passed.

| Stage | Evidence |
| --- | --- |
| Provider entry | channel `web`, referral reference stored on the command payload |
| Signup | `signupProvider` -> canonical `provision` |
| Verification boundary | unverified actor: `Verified mobile required` (`42501`); no digital clinic row |
| Provider identity | provider `559fc978-250c-49b6-b1cf-44ebf83b88ac`, person `c571de84-afaa-4246-934c-16ed945265de` |
| Organisation / account | account `f57e235e-aaf1-4ad0-881a-c7a445a5faca`, one organisation |
| Clinic | clinic `c5cff286-b269-4f31-b449-6136355a6b87` |
| Membership / RBAC | provider-clinic role `owner`; workspace role `owner` |
| Digital clinic | one active digital clinic linked to that clinic |
| WhatsMediCRM | workspace `activatedCapabilities.crm=true` |
| CareDesk / WhatsMedi One | `activatedCapabilities.caredesk=true`; one workspace context, provider type `DOCTOR` |
| 15-day trial | `digitalClinic=true`, ends `2026-10-11T13:52:53.553567+00:00` |
| Operational ready | same-key replay and a second key returned the same provider and clinic |

## Authorization

- Unauthenticated: `Authenticated actor required`
- Unverified activation: `Verified mobile required`
- Unverified workspace: `workspace_not_provisioned`
- Non-member: `Account membership required`
- Cross-account: `Cross-account access denied`
- Viewer below `agent`: `Insufficient role`
- Viewer provision: `Account role denied`
- Caller-supplied account id: `Cross-account access denied`
- Service client without an application authorization grant: `Application authorization required`
- Other tenant patient read: `Active purpose consent required` (`42501`)
- Other tenant workspace: `workspace_not_provisioned`
- Malformed account context: passed in `account-authorization.test.ts` on local PostgreSQL

## Replay

Same idempotency key returned the same result. A second key reused provider `559fc978-250c-49b6-b1cf-44ebf83b88ac` and the same clinic. The independent read counted one provider, organisation, clinic, membership, digital clinic, and trial.

## Safety

| Item | Result |
| --- | --- |
| Live database schema changed | NO |
| Migrations applied | NO |
| Migration history changed | NO |
| Real OTP / WhatsApp / provider transaction | NO |
| Commit / push | NO |
