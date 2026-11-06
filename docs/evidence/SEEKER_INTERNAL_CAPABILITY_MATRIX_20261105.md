# Universal seeker internal capability matrix — 2026-11-05

The final product boundary is universal: a WhatsMedi Seeker may seek
healthcare, health, fitness, medcare, prevention, coordination, or an
authorised healthcare action. “Core Adult Seeker” is not the release boundary.

Status values are deliberately evidence-bound:

- **LOCAL_PASS**: exercised with the canonical local/PGlite implementation.
- **LOCAL_PARTIAL**: every emitted result is locally verified, while the
  remaining named result kinds are deliberately withheld for lack of an
  authoritative source.
- **HOSTED_PASS**: separately recorded bounded synthetic evidence only.
- **READY_GATED**: code/contract exists but an external approval or service is
  deliberately required before use.
- **BLOCKED**: the authoritative durable contract does not yet exist; this is
  not represented as a working product capability.

## Current internal capability evidence

| Capability | Status | Evidence and safety boundary |
| --- | --- | --- |
| Health OS record, audit, reconstruction and HealthMap | LOCAL_PASS; prior bounded HOSTED_PASS | Canonical HTTP/repository contracts enforce server-derived tenant and actor, purpose consent, idempotency, audit and cross-tenant denial. `health-os.test.ts` includes 46 local tests. |
| Privacy-safe hyperlocal HealthMap / HeatMap projection | LOCAL_PASS; HOSTED_GATED | `derivePrivacySafeHyperlocalMap` plus `deriveHyperlocalCapacityAction` extend the existing HealthMap projection with consented, verified demand/supply/completion signals, coarse geography cells, freshness, dedupe, tenant isolation, minimum-cohort suppression and deterministic provider-approved reverse-capacity actions. Focused HealthMap suite: 9/9. Small or stale cohorts produce `NO_SAFE_ACTION`; no raw address, subject ID, conversation text, or manual map truth is accepted. The Greater Noida West golden path remains local synthetic only until hosted category, upload/session, messaging and verified-completion gates are approved. |
| Provider request → decision → seeker return | LOCAL_PASS; prior generic bounded HOSTED_PASS | PGlite Gate 5 keeps request, event, command and seeker-return state durable and idempotent. It never claims fulfilment or regulated execution. |
| Category-bound provider action | LOCAL_PASS; HOSTED_PENDING_PLATFORM_CONFIRMATION | The binding migration derives request → slot → service → independently reviewed binding → verified profile → versioned policy. The two schema prerequisites were applied and read back on Preview Synthetic; the category migration itself remains unapplied because Supabase's tracked-migration confirmation expired before execution. |
| Immutable provider response admission | LOCAL_PASS; HOSTED_GATED | An after-insert projection on the existing `provider.request_action` command creates one immutable, version-bound admission only after exact request/event/actor/correlation provenance is durable. It revalidates current self `appointment_booking` consent, tenant, provider binding, request state/version and dedupe before a `PROVIDER_RESPONSE` candidate can exist. No response migration has been applied remotely. |
| Provider clarification, status and completion | LOCAL_PASS | Restricted interaction record, version/idempotency checks, consent, provider ownership and seeker-return readback are covered locally. |
| Daily engagement candidates | LOCAL_PARTIAL (candidate only) | Deterministic candidates are emitted only from active, consented durable sources: `FOLLOW_UP_DUE`, `REPORT_AVAILABLE`, `APPOINTMENT_DUE`, `MEDICATION_DUE`, `REQUEST_STATUS`, and an immutable admitted `PROVIDER_RESPONSE`. Each has source revalidation, provenance, dedupe, expiry, suppression/snooze state and audit. No queue, recipient lookup or message is created. `DAILY_HEALTH_BRIEF`, `REFILL_DUE`, `PREVENTIVE_CARE_DUE`, `FITNESS_PROGRESS` and `NEXT_BEST_ACTION` remain withheld rather than synthesized. |
| Generic document-origin write | DENIED | The generic Health OS HTTP route rejects `document_extracted`; callers cannot forge document provenance. |
| Canonical seeker → person context | LOCAL_PASS; HOSTED_GATED | A frozen, process-branded `SeekerPersonContext` resolves only from `AccountAuthorization` plus purpose; it never takes account, family, actor or person selectors. Opaque server-owned selection handles are hash-only at rest, purpose-bound and revalidated for membership, consent, grant and relationship version. Trusted contexts now carry the positive durable `relationshipVersion`; legacy session rows carry an explicit initial server-owned relationship epoch. The local PGlite contract survives restart; no public authenticated route or hosted session/provisioning migration has been applied. |
| Private Health Vault provenance and correction lifecycle | LOCAL_PASS; HOSTED_SCHEMA_PASS; HOSTED_E2E_BLOCKED | `whatsmedi_health_vault_apply` records a server-only private object key, immutable SHA-256 version, scan gate, exact page locator, extraction, append-only correction and audit. The exact current migration is recorded on Preview Synthetic as `20261105071307`; readback confirms seven RLS-enabled tables, private Storage configuration and no anon/authenticated table or RPC access. Context-bound seeker registration/read/review methods derive the person from `SeekerPersonContext`; caregivers may read only with `VIEW_REPORTS` and cannot upload. A hosted authenticated upload/session path and a bounded synthetic hosted E2E remain unrun. |
| Private hosted storage and Storage RLS | LOCAL_PASS; HOSTED_SCHEMA_PASS; UPLOAD_E2E_BLOCKED | The migration creates a private MIME/size-constrained bucket and a restrictive `storage.objects` policy that denies anon/authenticated access even if another broad policy exists. Object keys are opaque and server-only. The migration applied only after semantic and checksum preflight; it does not create a public upload route or write any hosted synthetic document. |
| Scanner/extractor authority | LOCAL_PASS; HOSTED_PROCESSING_GATED | Server-only deterministic scanner/extractor adapters persist `UPLOADED → QUARANTINED → SCANNING → SAFE / REJECTED`, attesting scanner identity, retry/idempotency, extraction execution, exact source citation, audit and restart recovery. Extraction is denied before SAFE, after review withdrawal, on consent revocation, and across tenants. The processing migration is local-only; no real scanner/extractor vendor or hosted processing fixture is claimed. |
| Evidence-grounded AI document context | LOCAL_PASS | A branded seeker context and server-only Vault read yield only current-version, durable-SAFE, completed, identity-matched, page-cited findings. The processing bridge requires a matching completed extraction execution and coordinate citation, not merely base `scan_status=clean`. Each fact carries document/version/page/locator, extraction/review/correction/provenance/freshness/consent metadata. Forged, uncited, mismatched, revoked, unsafe or superseded evidence is withheld. No model call or clinical interpretation is made. |
| Evidence-grounded report explanation | BLOCKED | The new provenance snapshot exposes document/version/page/finding/correction IDs for future citation, but a separately authorised model/provider, reader authority and clinical safety evaluation are required before an explanation may be shown. No model call, diagnosis, prescription or normality inference was added. |
| Family/caregiver grant, revoke and scoped read | LOCAL_PASS (server-only, local PGlite) | Owner-only invite/revoke, named caregiver acceptance, exact permission allowlist, expiry, active membership recheck, audit and restart/replay are durable. Foreign-account or expired acceptance, invite replay, scope escalation, self-grant, non-owner revoke/ownership transfer, cross-person/cross-tenant and post-revocation access are denied. The server-only read adapter maps `VIEW_HEALTH_RECORDS`, `VIEW_REPORTS` and `MANAGE_REMINDERS` to the existing Health Context/reminder boundaries. A public channel/session invitation handoff and UI remain separately gated. |
| Medication reminder authority | LOCAL_PASS (outbound-ready only) | A confirmed verified non-AI medication plus `medication_action` consent yields an IANA-timezone-aware, source-bound `delivery_pending` occurrence. Pause, resume, cancel, snooze, immediate consent denial, audit and local-date DST dedupe are durable. It cannot create or alter a medication/dose/timing and sends no message. |
| Wellness/preventive engagement | BLOCKED | Existing content is educational/planned only. There is no person-scoped preventive/screening plan or fitness-progress record with consent, provenance and lifecycle state; emitting a candidate would fabricate a factual source. |
| Teen/parent/guided learning | BLOCKED | Requires age/guardian/assent and escalation policy contracts. |
| MedCareGPT contextual assistance | READY_GATED | A Health Context becomes trusted only after membership and purpose authorization. A forged plain object, cross-tenant context, revoked consent and emergency/unsafe structured intent are denied. A valid structured intent can produce only a durable `pending_review` proposal; it cannot execute a healthcare transaction. No real model invocation is claimed. |
| WhatsMedi™ Health Assistant identity and role context | LOCAL_PASS | The primary private conversational workspace displays `WhatsMedi™ Health Assistant`, `Your Personal Health & Healthcare Companion`, and the locked conversational greeting. Every Clinical AI and health-information prompt begins with the canonical WhatsMedi identity and a server-derived active role; capability prompts are appended and cannot replace it. MedCareGPT remains an internal reasoning/safety layer, while Clinical Copilot and MediMitra retain their distinct roles. |
| WaPilot/WhatsApp transport readiness | READY_GATED | A local server-only ledger holds opaque inbound/outbound-ready envelopes, correlation/WAMID fields, retry/unavailable state, channel identity, transport health and a reserved receipt contract. It has no endpoint, recipient, message content, credential, accepted delivery receipt or delivery-success transition. |

## Gate 5 category authority

`supabase/migrations/20261104190000_whatsmedi_gate5_category_service_binding.sql`
is local-only and forward-only. Its SHA-256 is
`69D15B7B494B80D8549BBC9AB970A49615106F7586593A18C143664C3F14FF7A`.

- Browser/API-key input cannot supply a provider ID or provider type.
- The server-only wrapper requires a verified, non-paused activation profile,
  an exact active service binding, an active current policy version and
  `appointment_booking` consent before invoking the existing action contract.
- A provider cannot self-bind; an owner/admin independent reviewer is required.
- Unknown specialty, wrong tenant, revoked/suspended profile, missing/revoked
  binding, stale policy, browser-role RPC and forged category paths fail before
  an action/event/interaction mutation.
- The checksum was re-verified exactly. A bounded prerequisite migration
  (`20261105050000_whatsmedi_provider_category_prerequisites`, SHA-256
  `5F15D83C18B082AF298749FB5C00491F5CC96A3E22950F3E2EEE68351F5039AB`)
  was applied to `kcwfjvyjpypysxqznqnc` (**WhatsMedi Preview Synthetic**).
  Readback confirms both prerequisite tables, RLS, anon/authenticated denial,
  service-role access, 14 static types and no enabled listing/regulated flags.
  The category-binding migration itself remains unapplied: the Supabase
  tracked-migration confirmation expired before the security-definer DDL could
  execute. No raw-SQL bypass was attempted.

## This-run local evidence

| Test / check | Result |
| --- | --- |
| `src/whatsmedi/carenetwork/gate5.test.ts` | 31 passed |
| Final combined universal-seeker suite (37 files) | 252 passed; includes seeker-person context/repository, context-bound Vault, deterministic scanner/extractor adapters, evidence-grounded document context, caregiver authority/read, Health OS/HealthMap, trusted AI proposal, WaPilot readiness, signed webhook, provider action and seeker-return contracts. Guardian/teen policy remains explicitly gated. |
| `src/app/api/provider/requests/route.test.ts` | 14 passed |
| `src/whatsmedi/carenetwork/provider-request-action-policy.test.ts` | 11 passed |
| `src/whatsmedi/carenetwork/provider-workflow-packs.test.ts` | 12 passed |
| `src/whatsmedi/provider-experience/universal-provider-platform.test.ts` | 7 passed |
| `src/whatsmedi/health-os/health-os.test.ts` | 46 passed |
| `src/whatsmedi/health-context/supabase-repository.test.ts` | 4 passed |
| `src/whatsmedi/carenetwork/seeker-return*.test.ts` | 7 passed |
| `src/app/api/seeker/requests/[requestId]/route.test.ts` | 2 passed |
| `src/whatsmedi/provider-experience/whatsapp-request-operations.test.ts` | 3 passed |
| `src/whatsmedi/health-os/health-map.test.ts` | 7 passed; includes privacy-safe hyperlocal demand/supply/gap suppression and fail-closed action tests |
| Health Vault + deterministic document-review focused suite | local PASS; includes restart/replay, consent/tenant denial, generic-snapshot key non-disclosure, scanner-principal binding, restrictive Storage RLS and malformed-locator RPC denial |
| Seeker-person / private evidence focused suite | 28 passed across 9 files; forged context, foreign/ambiguous subject, revoked/expired consent, caregiver scope, unsafe scan, rejected-current-version and context-bound Vault denial are covered |
| Caregiver authority + scoped read suite | local PASS; owner-only grant/revoke, named acceptance, exact scope, restart, active membership, cross-person/cross-tenant, expiry and revocation denial |
| Medication reminder suite | local PASS; verified non-AI source, consent, lifecycle controls, audit and canonical DST fallback dedupe/rejection |
| Engagement candidate suite | local PASS for five factual kinds; source/consent revocation or source transition immediately hides the candidate |
| Trusted-context / governed proposal suite | local PASS; trusted context → strict intent → `pending_review` only; forged/revoked/cross-tenant/emergency cases denied or withheld |
| WaPilot transport-readiness suite | local PASS; opaque envelope/replay/retry/unavailable/channel/tenant/browser-RPC denial without any delivery claim |
| `src/app/api/whatsapp/webhook/route.test.ts` | 38 passed |
| `npm run typecheck` | exit 0 |
| focused ESLint | exit 0 |
| `npm run lint` | exit 0; 0 errors and 63 pre-existing repository warnings |
| `npm run test:independence` | exit 0; 865 canonical source files checked |
| isolated `npm run build` | exit 0; `.next-seeker-universal-20261105` produced `BUILD_ID`; only its generated `tsconfig.json` entries were removed after the build |
| `git diff --check` | exit 0; line-ending notices only |
| homepage byte/diff check | PASS; `src/app/page.tsx` has no diff |

This evidence does not enable public registration, regulated health-service
execution, live messaging, remote DDL beyond the separately recorded
non-production provider-prerequisite migration, or a production deployment.

## Closure update — 2026-11-05

- **Remote prerequisite application:** the non-production project
  `kcwfjvyjpypysxqznqnc` accepted the tracked migration named
  `20261105050000_whatsmedi_provider_category_prerequisites`. Post-apply
  readback found both expected tables RLS-enabled; `anon` and
  `authenticated` have no SELECT on either, `service_role` does, there are no
  policies/RPCs added by the migration, 14 taxonomy rows are present and the
  unsafe activation-flag count is zero.
- **Provider-response admission:**
  `20261105051000_provider_response_engagement_admissions.sql` is a local
  forward-only migration, SHA-256
  `B58E7562B14F32367EC9BB93E02DCA365C08C75F47E50D9DFDE9CCBCB554F7A`.
  It was exercised with the provider category and engagement suites; it was
  not applied remotely.
- **Seeker session binding:**
  `20261105060000_seeker_person_session_binding.sql` is a local
  server-only, RLS-protected contract, SHA-256
  `89214F139260386222A9A15780E687BD8E554F33D32DD7C411B02A09C2383080`.
  The corresponding TypeScript service
  and RPC adapter accept no caller-selected subject during resolution. Local
  tests prove opaque-handle hashing, restart readback, active-authority
  recheck, foreign actor denial, revocation and append-only audit.
- **Final local regression evidence:** 15 focused files / 74 tests passed,
  including provider prerequisites/category/action, engagement, Vault,
  caregiver and seeker-session boundaries. `npm run typecheck`, `npm run
  lint`, isolated `npm run build`, `npm run test:independence` and `git diff
  --check` all exited 0. The homepage SHA remains
  `52EA69EC12587596F63B2B3BB747CCBD2BC34F2D1B160CD9507942A3C6BA8830`.

## Health Vault migration and local implementation — 2026-11-05

`supabase/migrations/20261105003000_health_vault_document_provenance.sql`
is an exact, forward-only migration. Its SHA-256 is
`95B51CA29FCF096ED572B6B0776FB7D8ABE860359337DB75AD977AE334512EEE`.
After a non-destructive semantic preflight it was applied once through the
supported tracked-migration mechanism to **WhatsMedi Preview Synthetic**
`kcwfjvyjpypysxqznqnc` as remote version `20261105071307`, named
`20261105003000_health_vault_document_provenance`. The canonical local
implementation is:

- `src/whatsmedi/health-os/document-vault.ts`
- `src/whatsmedi/health-os/supabase-document-vault-repository.ts`
- `src/whatsmedi/health-os/document-vault.test.ts`
- `src/whatsmedi/health-os/document-review-preparation.ts`
- `src/whatsmedi/health-os/document-review-preparation.test.ts`

The test uses an on-disk PGlite database and synthetic identities. It proves:

- registration, SHA-256 version lineage, exact replay and restart readback;
- scan-before-extraction, source-page/source-locator finding provenance and
  append-only correction/supersession;
- deterministic cited clinician-review preparation that withholds a possible
  wrong-person filing, never diagnoses or gives medication instructions, and
  explicitly says when a value was not compared;
- no automatic clinical-fact or healthcare-action creation;
- forged actor, URL/public-path, foreign-tenant, expired-consent and
  revoked-consent denials with zero denied writes; and
- RLS plus no `anon`/`authenticated` function or table-write privilege,
  generic-snapshot object-key non-disclosure, and rejection of a direct RPC
  attempt to persist a nested/content-like source locator.

## Hosted Health Vault gate — schema verification complete

The prior approved-byte archive hash was
`AC8955D5726A5685E8C8B7278824C7545D07A7193A5F0260870E689130AF4683`.
The current migration hash is
`95B51CA29FCF096ED572B6B0776FB7D8ABE860359337DB75AD977AE334512EEE`.
The reviewed semantic delta was additive/security-hardening only: a guarded
policy drop, restrictive private Storage denial, exact scanner attestor and
reviewer separation. It did not widen grants or apply destructive DDL. The
tracked migration is now recorded remotely. Fresh readback confirms all seven
Vault tables have RLS enabled, `anon` and `authenticated` lack SELECT, and
`whatsmedi_health_vault_apply` / `whatsmedi_health_vault_snapshot` execute
only for `service_role`. No hosted personal-document or scanner/extractor
fixture was written.

## Exact remaining internal blockers

1. The checksum-pinned hosted category-binding migration has not executed:
   the supported tracked-migration tool requires fresh explicit founder
   authorization naming
   `20261104190000_whatsmedi_gate5_category_service_binding.sql` for Preview
   Synthetic. Its policy/binding tables remain absent, so hosted category
   certification cannot start.
2. The local immutable `PROVIDER_RESPONSE` admission migration is not hosted;
   generic service-role event/interaction rows remain intentionally excluded
   from seeker-facing evidence until that separate migration is approved.
3. `REFILL_DUE`, `PREVENTIVE_CARE_DUE`, `FITNESS_PROGRESS`,
   `DAILY_HEALTH_BRIEF` and `NEXT_BEST_ACTION` remain withheld. The existing
   deterministic schedule draft is not a source of truth: it lacks immutable
   source-specific evidence, observed-at/freshness, source version, structured
   provenance, immutable event audit, source-specific verification and a
   candidate compiler. No candidate is emitted from it.
4. The durable seeker session contract is local-only. A public authenticated
   route/cookie lifecycle and approved hosted migration are still required
   before it can authorize an upload or a multi-subject WebView switch.
5. Hosted Health Vault E2E still requires an authenticated server upload route
   deriving a trusted subject, hosted provisioning/session migration, the local
   processing-authority migration
   (`46F3354528E2951A55DFCC1173B17AA3C7FA62865755F36C049274E09DD9D649`),
   bounded synthetic fixtures, and a separately approved scanner/extractor
   adapter. The schema base is present; no hosted document was written.
6. Guardian/teen governance remains **PLANNED_GATED**: explicit guardian
   relationship verification, age/assent, safeguarding, limited disclosure
   and transition rules do not exist. It must not be aliased to caregiver.

Teen and guardian remain **PLANNED_GATED**: no age, guardian relationship,
assent, safeguarding or teen-private-content policy was introduced.

## Alignment evidence — current working tree

- `20261105070000_seeker_person_provisioning_and_selection.sql` is local-only,
  SHA-256 `D4820199E8F81524504AF44E0C046951DD75A9CFD8C04A4AF2057AF38368D75C`.
  It returns `relationshipVersion` as well as the compatibility
  `bindingVersion`; the resolver rechecks the persisted binding version before
  producing a trusted context.
- `20261105071000_health_vault_processing_authority.sql` is local-only,
  SHA-256 `46F3354528E2951A55DFCC1173B17AA3C7FA62865755F36C049274E09DD9D649`.
  It is not a remote migration candidate until its hosted upload/session and
  scanner/extractor preconditions have separate approval.
- Focused current-working-tree validation passed: 15 files / 46 tests across
  assistant identity, orchestrator role context, self/dependant/caregiver
  provisioning, opaque session/selection, Health Vault provenance, durable
  scanner/extractor authority and evidence gating. All tests used only
  `.invalid` local fixture configuration. `npm run typecheck` and `npm run
  lint` exited 0; the isolated build exited 0 with `BUILD_ID` present;
  independence scan exited 0 (882 source files); `git diff --check` exited 0;
  homepage SHA remained
  `52EA69EC12587596F63B2B3BB747CCBD2BC34F2D1B160CD9507942A3C6BA8830`.
- The assistant context records only a server-derived active role, not a
  client-selected person or authority. It does not implement guardian/teen
  governance or relationship-version transition lifecycle; those remain
  separately gated rather than being represented as caregiver behavior.
