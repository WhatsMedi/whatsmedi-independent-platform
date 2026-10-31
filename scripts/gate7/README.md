# Local Gate 7 Proof

Requires Docker Desktop's Linux engine and Node 24 (TypeScript stripping for the shared guard). Uses Supabase CLI 2.113.0 and cached Playwright 1.63.0 without modifying package dependencies.

All fixture operations require loopback Supabase/API/database URLs and the shared production-target guard. The Docker database target is the local `supabase_db_wacrm` container. Never substitute hosted/production URLs, keys or database connections. This release candidate uses unique synthetic fixture emails/phones and account-scoped service checks, preserving earlier local fixtures. Restore counts must exactly equal the initial source count plus the five new users. Reset commands below are historical clean-stack setup instructions, not required for this candidate certification; reset deletes local data.

```powershell
npx --yes supabase@2.113.0 start --exclude studio,imgproxy,edge-runtime,logflare,vector,supavisor
npx --yes supabase@2.113.0 db reset --local --no-seed
docker run --detach --name gate7-local-redis --publish 127.0.0.1:6387:6379 redis:7-alpine
npm exec --yes --package=@playwright/test@1.63.0 -- playwright install chromium --no-shell
```

If the named Redis container already exists, start it rather than creating a duplicate. The app is run temporarily on 127.0.0.1:3107 by the proof runner and stopped in its cleanup. Local Supabase/Redis remain available afterward.

```powershell
$raw = npx --yes supabase@2.113.0 status --output json
if ($LASTEXITCODE -ne 0) { throw 'Local status unavailable; refusing fixtures' }
$env:GATE7_LOCAL_STATUS_JSON = $raw -join "`n"
try {
  npm exec --yes --package=@playwright/test@1.63.0 -- node scripts/gate7/local-b2b-proof.mjs
  $proofExit = $LASTEXITCODE
} finally {
  $env:GATE7_LOCAL_STATUS_JSON = $null
  $raw = $null
}
if ($proofExit -ne 0) { throw 'Local proof failed; inspect sanitized result JSON' }
```

Never print `$raw`, status JSON, cookies, storage state, passwords or request bodies. The runner passes status credentials in process memory, deletes that environment entry before launching the app, and writes only sanitized result metadata.

Proof: real browser login/cookie and workspace, service creation, first-party API authorization, independent authenticated PostgREST RLS, direct server-mediated table/RPC denial, roles, entitlement/revocation/malformed inputs, handoff/replay, durable audit and local logical recovery. Probe sign-out uses `scope: local`; global sign-out would revoke the browser sessions and invalidate later checks.

Recovery dump includes the complete local database (platform schemas plus synthetic fixtures), is retained temporarily under the OS temp directory and removed after verification. It restores into a fresh database, not over the running source: partial clean restores encounter Storage dependencies, and full in-place clean restores encounter inherited constraints. A temporary loopback PostgREST process verifies restored RLS using real local Auth JWTs and exercises owned/foreign B2B operations. Auth JWTs are issued by the original local Auth service; no restored Auth service startup is claimed. The recovered database/container are removed after checks, and the controlled source-name change is repaired from the restored value. This is not a production backup or hosted restore. External browser requests are blocked. No actual WhatsApp transport is invoked; `TRANSPORT=MOCKED` means external delivery is excluded from proof.

Final safe regression:

```powershell
npx vitest run --config vitest.gate7-safe.config.ts --reporter=json --outputFile=docs/gates/gate-7/gate7-final-tests-20261006.json
npm run typecheck
```

Production build must use isolated/synthetic process overrides, not production credentials. A local build or data restore does not authorize a Railway deployment, production migration or production rollback.
