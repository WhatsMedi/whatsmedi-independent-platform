# Seeker E2EBBC — bounded synthetic certification

Status: **SEEKER_E2EBBC_PARTIAL**

This evidence covers the bounded non-production synthetic round trip only. It
does not enable public collection, live WhatsApp delivery, regulated execution,
remote DDL, or a production deployment.

## Durable return boundary

- The existing Gate 5 provider-decision RPC remains the authority for a
  request, appointment, Health OS event, and command receipt.
- After that RPC commits, both existing provider decision ingress paths resume
  a deterministic internal seeker conversation record using
  `wm-internal:g5-return:<request-id>:<version>`.
- A return-write failure is deliberately retryable: the authority result is
  idempotent by its existing decision key, and a retry resumes the missing
  conversation record without creating a second one.
- The authenticated seeker status route derives its actor/account on the
  server, verifies the original customer conversation plus canonical contact
  mapping, rechecks active `appointment_booking` consent, and exposes only the
  matching request's safe state and derived HealthMap contribution.
- Follow-up synchronization is limited to the pre-existing
  `provider_confirmation` row and requires a separate, active `follow_up`
  authorization. It creates no new follow-up and never sends a transport
  message.

## Hosted synthetic evidence

Target: `kcwfjvyjpypysxqznqnc` (approved isolated synthetic project)
Run: `G5CERT-20261104123807-5063d288`

| Check | Evidence |
|---|---|
| Signed seeker ingress/replay | concurrent HTTP `200, 200, 200`; replay `200`; exactly one provider request |
| Provider authority | inbox `200`; same-account non-provider `403`; foreign verified provider `403`; forged provider `400`; forged account `403`; revoked staff `403` |
| Provider decision | accepted `200`; duplicate same-key decision `200`; request state `accepted`, version `2` |
| Seeker return/status | owner status `200`; foreign seeker `403`; post-revocation seeker status `403` |
| Durable return | one `bot` message with the deterministic message id; one synchronized `scheduled` follow-up |
| Health OS/HealthMap | one `provider_operational_state` event with accepted state/version; status response derived one fresh HealthMap entry from it |
| Retirement | all five temporary synthetic authentication identities were banned/retired after the run |

Read-only project preflight confirmed the required existing tables and no
`anon`, `authenticated`, or `PUBLIC` EXECUTE grant on
`whatsmedi_provider_decide`.

Read-only post-run database readback confirmed exactly one provider request,
one accepted version-2 event, one bot return record, one scheduled follow-up
tagged with the accepted decision/version, and five retired synthetic users.

## Local verification

`npm test -- src/whatsmedi/carenetwork/seeker-return.test.ts src/app/api/seeker/requests/[requestId]/route.test.ts src/app/api/provider/requests/route.test.ts src/whatsmedi/provider-experience/whatsapp-request-operations.test.ts src/whatsmedi/carenetwork/gate5.test.ts src/whatsmedi/health-os/health-map.test.ts`

- 9 files: 67 tests passed; 5 explicit skips (72 total).
- Includes provider-write fault/recovery, response-loss restart recovery,
  projection fault/recovery, foreign-provider denial, stale-version denial,
  revoked consent, expired reservation, duplicate decisions, and seeker return
  authorization cases.

`npm run typecheck`, changed-file ESLint, `npm run test:independence`,
`git diff --check`, and the isolated production build all completed with exit
code 0. The independence scan covered 827 non-test source files.

## Universal category contract matrix

| Family | Current classification | Evidence boundary |
|---|---|---|
| Doctor | SUPPORTED_BY_UNIVERSAL_CONTRACT | Registry/workflow contract; category-specific hosted run not claimed |
| Clinic | SUPPORTED_BY_UNIVERSAL_CONTRACT | Registry/workflow contract; category-specific hosted run not claimed |
| Pharmacy | SUPPORTED_BY_UNIVERSAL_CONTRACT | Legal/provider gates remain enforced; no commerce activation |
| Lab | SUPPORTED_BY_UNIVERSAL_CONTRACT | `DIAGNOSTIC_LAB` contract |
| Imaging | CATEGORY_POLICY_GAP | Backend `IMAGING_CENTRE` exists; public onboarding mapping is absent |
| Dental | SUPPORTED_BY_UNIVERSAL_CONTRACT | `DENTIST` contract |
| Optical | CATEGORY_POLICY_GAP | Intentionally restricted preview; no provider workflow pack |
| Physiotherapy | CATEGORY_POLICY_GAP | Supported by rehabilitation alias; public taxonomy is broader |
| Homecare | SUPPORTED_BY_UNIVERSAL_CONTRACT | `HOMECARE` contract |
| Nursing | CATEGORY_POLICY_GAP | Supported by allied-healthcare alias; public taxonomy is broader |
| Hospital | SUPPORTED_BY_UNIVERSAL_CONTRACT | `HOSPITAL` contract |
| Specialty | CATEGORY_POLICY_GAP | Public category currently maps only to mental-health workflow |

The hosted test proves the generic universal Gate 5 request/decision spine,
not a commercial or category-specific live workflow for every family.

## Remaining controlled-live blocker

The current provider route safely supports only `accepted` and `rejected`.
Clarification and later status-update transitions require an explicit,
versioned authority/consent/payload contract and category/public-taxonomy policy
decisions (especially Imaging, Optical, Physiotherapy, Nursing, and Specialty)
before the universal seeker journey can be accepted as fully current-verified.
