# Gate 7 read-only forensic audit

Audit date: 2026-10-06, Asia/Calcutta. Yesterday means 2026-10-05.
Gate 7 OPEN. Gate 8 NOT STARTED.

## Scope and evidence limits

Only local reads, Railway metadata/configuration reads, and HTTPS GET requests were performed. No recovery update, sign-in, email, migration, deployment, restart, SSH-key registration, credential replacement, key rotation, commit, or production data mutation was performed. Local additions: this report and forensic-readonly.tmp.ps1. The original recovery script was not edited or executed.

Historical JSON files are claims recorded by earlier runs, not independently retained HTTP transcripts. Historical PASS assertions without raw execution evidence are distinguished from current independent read-back. No tests or builds were rerun against the dirty working tree: that would not certify the deployed source and some repository tests exercise production writes. Existing unrelated changes were preserved.

## Production target

Live Railway status returned:

| Field | Value |
|---|---|
| Project | nurturing-vibrancy |
| Project ID | 5d09f04e-3f47-410c-8ae9-e6af020f09db |
| Environment | production |
| Environment ID | 46ae13d3-c08d-4424-9cff-9be30bdd3a8c |
| Service | wacrm |
| Service ID | ddee69d9-3734-4bd4-9cfb-9559d54f50ec |
| Active deployment | 600e02c5-f8bf-4841-b22f-75f3b0d7d9bf |
| Deployed SHA | 909c11762700b05e3824d0d014bf50a2c08fb849 |
| Status | SUCCESS; instance RUNNING |
| Source | WhatsMediHQ/wacrm; medcaregpt-platform-20260922 |
| Public URL | https://wacrm-production-4ab2.up.railway.app |
| Public target port | 8080 |
| Builder | DOCKERFILE; /Dockerfile |
| Replica configuration | One replica in sfo |
| Pre-deploy command | null |

All inspected Gate 7 evidence names this project/environment/service and the same public domain. This proves consistency of recorded targets, not that every unrecorded historical invocation used the correct environment. The password script consumes caller environment variables and never pins or checks Railway identity; its historical invocation environment was not retained.

## Supabase identity and credential authorization

Explicitly targeted Railway variable reads were captured in memory, never printed raw. Configured URL: https://tyaittqixrzufrqbppqb.supabase.co. Project reference matches the historical Gate 5 production migration-verification.json. The configured service credential is a three-part legacy JWT, with decoded non-secret role service_role and project claim tyaittqixrzufrqbppqb. Its expiry claim is in the future. Decoding alone does not verify a signature; successful authenticated Admin GET provides the authorization evidence.

The production login JavaScript assets contain this exact URL and the configured public credential, compared in memory without displaying that credential. Public GET /auth/v1/settings succeeds. The configured NEXT_PUBLIC_SITE_URL matches the Railway production origin. No current localhost/development URL mismatch was found.

GET /rest/v1/profiles and GET /auth/v1/admin/users/{id} succeed using exactly the header construction in the recovery script. This confirms current service-role authorization for the Admin user-read endpoint. A password-update permission/result was not tested. A legacy service_role JWT supports this header format; an opaque sb_secret credential would need different manual-header handling, but that is not the current format. Official reference: https://supabase.com/docs/guides/getting-started/api-keys.

Railway variable-list configuration is not a dump of the running container. Production health's database success independently shows that the deployed server can authenticate its PostgREST readiness GET; it does not independently reveal the exact running service credential. Historical local-to-production key copying is recorded, but project/role/current successful reads do not certify the safety of every historical copy.

## Owner identity

| Field | Read-only result |
|---|---|
| Owner email | nkhc.sandeep@gmail.com |
| Auth user ID | 78ee486d-2f5b-4bff-8bd5-80c59ead83a2 |
| Profile user_id | 78ee486d-2f5b-4bff-8bd5-80c59ead83a2 |
| Tenant ID (profiles.account_id) | fa5d1da0-52e2-4395-96ba-3508fee1c04b |
| account_role | owner |
| Confirmation | Confirmed |
| Recovery-script target match | True |

The script's hardcoded email and tenant identify this production owner. The served login bundle uses the same Supabase project. A completed browser login/session identity and working password remain unproven; no login was attempted.

## Exact recovery mechanism and failure analysis

Source: recover-existing-owner-password.tmp.ps1, unchanged, untracked.

1. Reads NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY from the invoking process. It calls TrimEnd before checking URL presence; a null URL can throw before the intended validation message.
2. Sends apikey equal to the service key and Authorization Bearer equal to the same service key.
3. GETs /rest/v1/profiles?select=user_id,account_id,account_role&account_id=eq.<tenant>. It fetches every tenant profile, not only the owner.
4. GETs /auth/v1/admin/users/<profile.user_id> for each returned profile. Any failed non-owner lookup aborts the whole operation before target resolution finishes.
5. Selects profiles matching the hardcoded email, tenant, owner role, and either confirmation field. Exactly one match is required. It does not explicitly compare authUser.id to profile.user_id or check ban/deletion state.
6. Prompts twice for a password, requires each entry to be at least 16 characters, converts SecureStrings to BSTR plaintext temporarily, and requires ordinal equality.
7. Serializes a password-only JSON body and issues PUT /auth/v1/admin/users/<resolved-id>. This is a direct Admin REST update, not the SDK's user-session updateUser call. It sets its success flag only after the request returns without throwing.
8. Empty catch discards every exception. Finally clears references/disposes password buffers, then prints PASSWORD_UPDATE=FAILED when the flag is false.

The diagnostic patch did not apply: the empty catch remains. FAILED can mean a missing/null environment variable, GET failure, owner-resolution failure, canceled/invalid/mismatched password input, serialization/runtime failure, or rejected/ambiguous PUT. If the server committed a write but the response was lost, FAILED also does not prove no password change occurred. The historical HTTP status, Supabase error code, message, exception type and last completed stage were not retained.

Current read-only reproduction passes profile lookup and Admin lookup with production configuration. That rules out a current credential-format/project mismatch in this path, but cannot reconstruct the environment or response from failed historical invocations. Whether those failures occurred before or during the PUT is UNPROVEN. There is no evidence for claiming a specific Supabase rejection or claiming that a password update persisted.

forensic-readonly.tmp.ps1 is a separate GET-only diagnostic. Its error output includes stage, HTTP status, safe code, allowlisted/redacted message and exception type; it suppresses raw errors, credentials and headers. It contains no password prompt or PUT/POST/PATCH/DELETE. This audit encountered no Supabase GET error, so no historical update error was recovered. The original writing script was deliberately not instrumented and rerun.

## Historical claim assessment

PROVEN means supported directly by current provider/source/read-back evidence for its stated scope. PARTIALLY PROVEN means a narrower claim is supported or execution is documented only by an assertion file. UNPROVEN means sufficient evidence was not obtained. CONTRADICTED means inspected evidence conflicts with the claim.

| Claim | Classification | Finding |
|---|---|---|
| Certified SHA equals current deployed SHA | CONTRADICTED | Earlier certification names 31d3..., 1e14..., 06de... or fa38...; current deployment is 909c.... Earlier time-specific matches can still be valid. No complete Gate 7 certification of 909c... was found. |
| Production build | PROVEN for deployed success; PARTIALLY PROVEN for exact local test claims | Railway marks the current deployment SUCCESS/RUNNING. Local build/test totals are assertion JSON, not raw transcripts; local working tree was dirty. |
| Health | PROVEN currently | HTTPS GET /api/health returns status ok, database ok, redis ok, meta disabled. Historical continuity is PARTIALLY PROVEN. |
| PostgreSQL | PARTIALLY PROVEN | Authenticated PostgREST readiness and profile reads work. This does not certify direct SQL access, full schema, migration ledger, or integrity. |
| Redis | PROVEN for current PING connectivity | Readiness performs Redis PING; no load/availability guarantee follows. |
| Multi-instance Redis | PARTIALLY PROVEN | Evidence reports two independent processes, 16 requests, seven allowed/nine denied, TTL and reconnect checks. These were in one container, not two deployed replicas; production has one replica. No raw output is preserved here. |
| Encryption classification failure | PARTIALLY PROVEN historically | Repeated JSON reports one WhatsApp row/two fields, neither decrypting under current/previous keys. No ciphertext was fetched or decryption rerun in this audit; current classification is UNPROVEN. |
| ENCRYPTION_KEY | PROVEN for current configured nonempty presence; UNPROVEN for present decryptability | Presence/format is not proof of the right key. Historical evidence says it did not decrypt existing WhatsApp fields. |
| ENCRYPTION_KEY_PREVIOUS | PROVEN for current configured nonempty presence; PARTIALLY PROVEN for injection chronology | Historical 10:59Z evidence says absent/empty; 11:08Z evidence says present. These are different snapshots, not proof it was consistently present. Successful recovery under it is unsupported. |
| WhatsApp credential recovery completed | CONTRADICTED by latest recovery evidence | post-recovery-verification reports current=0, previous=0, neither=2 and no confirmed replacement event. It does not establish whether a failed/partial write ever occurred. Implementation exists, completion does not. |
| Password-reset/callback implementation exists | PROVEN | 909c... adds callback, reset page/API, helper and marker. Successful production email-to-reset-to-login is UNPROVEN. |
| Supabase URL assumptions | PROVEN currently; PARTIALLY PROVEN historically | Current configured URL, service JWT project claim, historical project ref and served public bundle agree. Mere variable presence or matching URL did not prove copied credential ownership. |
| Migration history consistent | UNPROVEN; clean-history claim conflicts with documented drift | Historical evidence reports 53 registered migrations plus unregistered applied predecessors, 48 tracked versus 59 working-tree SQL files. Current catalog/ledger was not verified. Do not infer permission to replay them. |
| WhatsApp production smoke PASS | CONTRADICTED | Evidence explicitly records NOT_RUN; infrastructure HTTP smoke is not WhatsApp workflow smoke. |
| Production admin access | PARTIALLY PROVEN | Admin API credential authorization and owner record confirmed now. Interactive owner/admin login remains UNPROVEN. |
| Restart recovery | PARTIALLY PROVEN | Historical deployment restart/recovery assertion exists for 1e14...; no current restart was performed. |
| Production configuration fully safe | CONTRADICTED as an unconditional PASS | Working health and valid key shape do not resolve encryption failures or migration drift; Meta is disabled. |
| Safe degradation and focused tests | PARTIALLY PROVEN | Test source and assertion summaries exist; no independently captured execution was inspected for all claimed totals. |
| Deployment reproducibility | PARTIALLY PROVEN | Hosted image runs; original Compose/Docker-runtime reproducibility was blocked. |
| Entire recovery sequence made zero production writes | CONTRADICTED if claimed globally | production-certification explicitly records populating Railway variables; Redis test explicitly describes INCR/expiry/deletion of test keys; deployments/restarts and SSH-key registration are recorded. Some stage-specific zero-write statements were limited to DB ciphertext and can be valid. Password PUT attempts are reported by the user, but outcomes are unknown. |

The versioned encryption/previous-key support was described as NOT_DEPLOYED in an early snapshot, but is included in ancestor 06de... of the current deployed SHA. Treat those descriptions as historical snapshots, not current state.

## Code risks found, without changes

WhatsApp recovery route says it replaces only known-undecryptable credentials, but reads only id, phone_number_id and updated_at: it does not verify the old ciphertext is actually undecryptable. Its role check, Meta access-token validation, active-key roundtrip and compare-and-swap are real controls; it does not verify that the provided webhook verification token matches Meta's configured token. No production replacement success is established.

Callback accepts any successfully exchanged PKCE code and creates a recovery marker without explicitly verifying recovery purpose. The marker is signed and time-bounded but not bound to the user ID/session. Reset POST checks authenticated user, marker and origin. This does not prove a cross-user exploit, but the dedicated-recovery-session claim needs review. The marker also depends on ENCRYPTION_KEY, so a future key change invalidates outstanding markers. These findings do not establish that rollback is required and do not explain the independent Admin REST script's failure.

Supabase redirect allowlist/email delivery/template behavior was not inspected. Correct NEXT_PUBLIC_SITE_URL alone cannot prove the recovery email/callback works.

## Git inventory

All following commits are ancestors of the active deployed 909c... and are included in its source history. Inclusion does not mean each original line survives every later commit. Git log shows no Oct 6 commit in the inspected recovery sequence. No commit or revert was made during this audit.

| Commit | Parent | Purpose | Files changed |
|---|---|---|---|
| 909c11762700b05e3824d0d014bf50a2c08fb849 | fa38debf1a9da20c682d72a187641b93135ad4ca | Password recovery UI, callback and reset API | src/app/(auth)/forgot-password/page.tsx; src/app/(auth)/reset-password/page.tsx; src/app/api/auth/password-reset/route.ts; its route.test.ts; src/app/auth/callback/route.ts; its route.test.ts; src/lib/auth/password-recovery-marker.ts; src/lib/auth/password-recovery.ts; src/lib/auth/password-recovery.test.ts |
| fa38debf1a9da20c682d72a187641b93135ad4ca | 06de7b59806931a23498f5a63c1a7c694b404b3f | Credential replacement endpoint/UI | docs/gates/gate-7/evidence-20261005-final-blockers/whatsapp-credential-recovery-phase-a.json; src/app/api/whatsapp/config/recover/route.ts; its route.test.ts; src/components/settings/whatsapp-config.tsx |
| 06de7b59806931a23498f5a63c1a7c694b404b3f | 1e14ac27caece697edd692f887349c18238ffd7c | Encryption support, audit and recovery tooling | Six evidence JSON/SQL files listed below; scripts/gate7-encryption-production-audit.mjs; scripts/gate7-redis-multi-process.mjs; scripts/gate7-reencrypt-encryption.mjs; src/lib/runtime-config.ts; its test; src/lib/whatsapp/encryption.ts; its test |
| 1e14ac27caece697edd692f887349c18238ffd7c | ff880934c9a8ad8c463bc105c5b95c8329308b7f | Supabase readiness GET | src/app/api/health/route.ts; its route.test.ts |
| ff880934c9a8ad8c463bc105c5b95c8329308b7f | 31d3bd4d6ead3c7c2b4036beddd74af93a2141ac | Allow private Railway Redis hostname | src/lib/runtime-config.ts; its runtime-config.test.ts |
| 31d3bd4d6ead3c7c2b4036beddd74af93a2141ac | c8867b5dbffdb0e44df4e8bc63c76fe20981f816 | Explicit public Supabase build arguments | Dockerfile |
| c8867b5dbffdb0e44df4e8bc63c76fe20981f816 | 416f7a60c394bbf8bc46fd3aaced2e6169661989 | Optional Meta startup integration | src/app/api/health/route.ts; its route.test.ts; src/lib/runtime-config.ts; its runtime-config.test.ts |
| 416f7a60c394bbf8bc46fd3aaced2e6169661989 (Oct 4 precursor) | 84354f8af1c881dc0c7b1ec492088aa836b1834f | Distributed Redis limiting and deployment checks | Complete list below |

06de... evidence files under docs/gates/gate-7/evidence-20261005-final-blockers/: encryption-rotation-audit.json, gate7-current-decision.json, migration-history-audit.json, migration-readonly-query.sql, redis-multi-process.json, regression-and-smoke.json.

416f... complete file list:

```text
.env.local.example
Dockerfile
docker-compose.yml
docs/docker.md
docs/gates/gate-7/ACCEPTANCE.md
docs/gates/gate-7/verification.json
instrumentation.ts
package-lock.json
package.json
src/app/api/account/api-keys/[id]/route.ts
src/app/api/account/api-keys/route.ts
src/app/api/account/invitations/[id]/route.ts
src/app/api/account/invitations/route.ts
src/app/api/account/members/[userId]/route.ts
src/app/api/account/route.ts
src/app/api/account/transfer-ownership/route.ts
src/app/api/ai/autoreply/[conversationId]/route.ts
src/app/api/ai/config/route.ts
src/app/api/ai/draft/route.ts
src/app/api/ai/knowledge/[id]/route.ts
src/app/api/ai/knowledge/reindex/route.ts
src/app/api/ai/knowledge/route.ts
src/app/api/ai/playground/route.ts
src/app/api/ai/test/route.ts
src/app/api/health/route.ts
src/app/api/invitations/[token]/peek/route.ts
src/app/api/invitations/[token]/redeem/route.ts
src/app/api/whatsapp/broadcast/[id]/resume/route.ts
src/app/api/whatsapp/broadcast/route.ts
src/app/api/whatsapp/react/route.ts
src/app/api/whatsapp/send/route.ts
src/lib/ai/auto-reply.ts
src/lib/auth/api-context.ts
src/lib/deployment-config.test.ts
src/lib/rate-limit.test.ts
src/lib/rate-limit.ts
src/lib/runtime-config.test.ts
src/lib/runtime-config.ts
```

Revert assessment: no inspected commit is proven to cause the password-script failure. A broad revert is not supported by the evidence. In particular, reverting 06de... blindly could remove readers for any versioned ciphertext written since deployment; current data format inventory was not obtained. The fa38... guard mismatch and 909c... recovery-purpose/session-binding concerns need review, but a required rollback is not established. Nothing was reverted.

## Final result

```text
PRODUCTION TARGET | PASS
SUPABASE PROJECT MATCH | PASS
SERVICE ROLE AUTH | PASS (Admin GET; password PUT outcome untested)
OWNER IDENTITY | PASS
PASSWORD UPDATE ROOT CAUSE | UNPROVEN
YESTERDAY'S WORK | PARTIALLY VALID
DATA WRITES DURING THIS AUDIT | 0
DEPLOYMENTS DURING THIS AUDIT | 0
```

Exactly one recommended next action: retrieve the existing Supabase Auth logs for the timestamps of the failed recovery attempts through read-only access, retaining only method/path, HTTP status, error code and sanitized message to determine whether the Admin PUT was reached and rejected. Do not rerun the update to obtain evidence. This action was not executed.
