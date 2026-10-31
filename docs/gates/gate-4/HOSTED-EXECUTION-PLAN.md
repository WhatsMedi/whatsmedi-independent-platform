# Gate 4 hosted execution plan — NOT AUTHORIZED / NOT EXECUTED

Project: `tyaittqixrzufrqbppqb` (WhatsMedi's Project, ap-southeast-1, ACTIVE_HEALTHY). Read-only snapshots: `hosted-preflight/project.json`, `schema.json`, `history.json`, `review.json`. History has 51 versions, latest 20260927090000; no Gate 4 functions or proposed identity collisions. Optional predecessor 20260926140000 remains unapplied and is not a dependency of Gate 4. Do not apply or register it.

## First mutation

After explicit approval only, from repository root:

`powershell -NoProfile -File docs/gates/gate-4/apply-authorized-migration.ps1 -HostedExecutionApproved`

This reads the existing Windows Credential Manager credential in memory, verifies target, migration SHA-256, predecessor count/latest and absent Gate 4 functions, then POSTs one transaction to `https://api.supabase.com/v1/projects/tyaittqixrzufrqbppqb/database/query`. The transaction creates only the four functions/two triggers in `supabase/migrations/20260927110000_whatsmedi_gate4_operational_execution.sql` and registers only its own version/name/original SQL in `supabase_migrations.schema_migrations`. No predecessor replay. No new tables, columns, indexes or RLS policies. Inspect independent function definitions/ACLs, trigger definitions and stored statement hash before continuing. Unexpected default privileges must stop the run; do not silently grant or broaden access.

## One run-owned certification scope

Run label: `gate4-20260927`. Exactly two synthetic Auth actors:

- `gate4-20260927-provider@example.invalid`, fictional phone `+12025550188`: isolated owner/provider account A.
- `gate4-20260927-outsider@example.invalid`, fictional phone `+12025550190`: isolated account B for ordinary authenticated cross-account denial.

Patient fixture: `SYNTHETIC Gate4 patient`, fictional phone `+12025550189`, account A. Provider/organisation/clinic/service names all begin `SYNTHETIC gate4-20260927`. A synthetic WhatsApp channel ID `gate4-20260927-channel` binds only account A. Server-generated Auth/account/person/clinic/provider/service/contact/conversation UUIDs must be captured immediately in the run manifest before dependent operations; no guessed IDs or pre-existing identities. Fixture scope is two accounts, two Auth actors, one provider, one organisation/clinic/digital clinic/service, one patient/journey/conversation, and necessary canonical mappings/consents/provisioning ledgers. Canonical provisioning may create the provider's own person/contact; retain those generated IDs in the manifest. No third Auth actor without further authorization.

Use Supabase Auth Admin `POST /auth/v1/admin/users` with disposable random passwords and confirmed synthetic email/phone fixture state, then normal `POST /auth/v1/token?grant_type=password` for independent authenticated sessions. These are test fixtures, not proof of SMS/mobile verification. Do not enable or alter Auth configuration. Passwords/tokens exist only in process memory. Test channel access_token is an inert marker, never a usable Meta credential. A fresh process-local HMAC secret signs synthetic envelopes and is discarded; no real META_APP_SECRET is changed.

Use existing canonical account authorization, `operate` provision/service/entry/consent operations, synthetic patient-self appointment consent, and persisted synthetic inbound messages. Invoke actual `handleSignedGate4Inbound` → production runtime → narrow Gate 4 RPC adapter/finalizer. Never substitute routing, runtime, executor, adapter or database persistence with mocks. External delivery remains disabled/mocked. The Next webhook dispatch is separately verified by a disclosed local wiring test; hosted certification must not mislabel direct signed-handler invocation as a real Meta delivery.

At most 50 synthetic messages and 20 Gate 4 execution attempts, with their generated appointment/task/follow-up/event/audit/ledger records. Test same key replay, changed payload, concurrent calls, unsigned/spoofed account/contact/channel, malformed/unsupported input, capability/direct-executor denial, revoked/expired/missing consent, inactive/wrong-account service/provider, ordinary anon/authenticated RPC/table denials, fabricated-result denial and immutable-history denial. Modify only manifest-owned consent/provider/service state for negative cases, then retire it. Local fault-injection proves rollback; do not install hosted fault triggers. Hosted rollback probes, if needed, must be enclosed in explicit rollback transactions against run-owned IDs only.

Fresh child process with its own Auth session must reconstruct account A Patient 360/Health OS and verify pending appointment, CRM task, follow-up, operational event, next action and trace. Auth actor B must be rejected by application account/person authorization and ordinary RLS/privilege probes; service_role success is not ordinary-role proof. Use the existing backend service client only behind canonical application authorization. Record named assertions and sanitized counts/IDs, never credentials.

## Existing-data protection and recovery

Capture unrelated row fingerprints/counts immediately before fixture creation and after retirement, plus all existing function/RLS/history hashes. The only intended shared schema changes are the new functions/triggers and their own history row. Historical Gate 1–3 evidence and predecessor migration rows stay byte-identical. No existing patient/provider/account records may be updated. Reject any proposed identity collision instead of reusing it.

Migration is transactional. On timeout/uncertain result, stop and read history/schema; never retry blindly. If applied, retain the additive migration and diagnose. No destructive rollback, history deletion, privilege broadening or trigger disabling is authorized. If finalization fails after appointment persistence, retain the executing claim and pending appointment for explicit reconciliation; replay must not create another request or report success. Terminal execution/event history stays immutable.

## Cleanup / retirement

Manifest-owned disposable WhatsApp configuration/messages and unused transient fixtures may be removed only after their foreign keys and immutable dependencies are checked. Never cascade-delete accounts/Auth users/persons with retained history. Retain synthetic account/person/provider/clinic/service/journey/appointment/task/follow-up/consent/ledger rows required by terminal audit/history; mark operational fixtures inactive/retired where supported and revoke consent. Do not mutate a terminal execution or health event. Record each retained row and reason.

Ban both Auth actors, remove their usable sessions/refresh tokens, downgrade their profiles to viewer, and rotate disposable passwords to random values that are discarded. Do not keep active synthetic credentials. Verify no run-owned session remains. Compare all unrelated fingerprints and frozen evidence hashes. Preserve sanitized request/trace/assertion/read-back/cleanup results and schema/source hashes under `docs/gates/gate-4/`. No credentials, raw real-user data or real provider confirmation may appear in evidence.

Gate 4 remains OPEN until hosted checks, independent read-back, retirement verification and final regressions pass. Gate 1–3 remain CLOSED; Gate 5–8 remain NOT STARTED.
