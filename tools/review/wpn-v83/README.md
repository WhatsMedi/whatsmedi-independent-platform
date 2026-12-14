# V8.3 private disclosure engineering review

This is the static review adapter for the existing review project, not a replacement for the production Next.js platform.

Deployment: https://whatsmedi-pharmacy-ui-v2-review-roj0qzp3l-drsmhealth-2137.vercel.app

Backend: existing synthetic preview project only. The JWT-protected edge function invokes the existing service-only wpn_private_disclosure_v1 RPC after verifying the user and resolving the owned provider. No new privileges, schema changes or production release. The client uses only a publishable legacy anon key, never a service key. Access tokens are held in memory.

Database regression: 8 checks passed in a rollback-only test; no test drafts remain. Protected HTTP: home/workspace/workspace.js 200. Authenticated browser E2E login/save/reload not independently run because a valid synthetic account session is unavailable. No production acceptance claim. Retail-only private draft; public listing, QR and all regulated operations remain disabled. For a new preview URL, update the exact allowed origin in edge/index.ts through reviewed deployment process. Do not collect real documents or patient data here.
