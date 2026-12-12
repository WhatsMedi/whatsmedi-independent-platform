# WPN reuse-first integration decision candidate — 13 Dec 2026

Base inspected: codex/independent-preview, PR #13 base b3f754cf2beff4ed0371b5386d8d71ed287f3673. This is source review, not runtime acceptance.

| Existing source | Evidence and reuse decision |
| --- | --- |
| src/whatsmedi/pharmacy/identity.ts and types.ts | Existing pharmacy ID, provider ID, partner ID, slug, QR ID and private workspace link. Reuse canonical allocation; do not create a competing pharmacy identity. |
| src/whatsmedi/pharmacy/persistent-service.ts | Existing session and AAL2 checks, provisioning RPC and pharmacy authorization. Verify actual canonical database lineage before reusing; never expose generic programme operations to WPN. |
| src/whatsmedi/pharmacy/digital-growth-service.ts and src/app/api/pharmacy/digital-growth/route.ts | Existing bounded growth adapter and operator authentication, but save returns 503 pending B2.2 persistence. Extend its private workspace; do not claim persistence. |
| src/whatsmedi/provider-experience/universal-provider-platform.ts | Reuse shared provider lifecycle, workspace, credentials and audit. Contract is descriptive, not entitlement. |
| supabase/migrations/20261015130000_whatsmedi_universal_provider_activation.sql and 20261105170000_atomic_provider_verification.sql | Existing composite provider key and independent credential review. Reuse after hosted schema parity and specific pharmacy credential requirements are verified. |
| src/whatsmedi/pharmacy/host-routing.ts | Existing partner.whatsmedi.com and pharmacy.whatsmedi.com routing conventions; verify live DNS and deployment before use. |
| src/whatsmedi/website/pharmacy-provider-page.tsx | Existing public provider page and FAQs; adapt public proposition to technology-only network and remove premature commerce calls to action in WPN release scope. |
| src/whatsmedi/pharmacy/discovery.ts | Existing account-scoped matching includes serviceability and pickup/delivery criteria. Reuse only appropriate neutral discovery primitives after legal and data-boundary review, not the transaction matching flow. |
| src/whatsmedi/pharmacy/page-registry.ts, programme.ts, src/app/pharmacy/[[...segments]]/page.tsx, pharmacy-bridge | Existing request, prescription, checkout, order and refill code/routes. Preserve history; isolate from WPN UI and verify server-side deny/feature gates before launch. Do not assume disabled globally. |
| src/app/medimitra/page.tsx | Partner direction and login entry exist; earnings, partner workspaces and network views explicitly planned. Reuse brand and entry, implement missing attribution only. |
| src/whatsmedi/provider-experience/service.ts | Value ledger RPC and provider context exist. Reuse only approved technology activity metrics; no medicine commerce attribution. |

Supersedes any implied decision in registry-schema-review.md to allocate a second canonical pharmacy ID or URL. The draft UUID is at most a private disclosure draft identifier; canonical pharmacy identity, partner code and QR ID remain owned by existing identity allocation. Reconcile existing pharmacy persistent store, wm_bridge lineage, provider/premises cardinality and slug uniqueness before promoting any schema candidate. No new migration or public routes approved.

New work limited to versioned FSDA disclosure schema, weekly stock import/validation, hospital price ledger, owner approval and public-safe projection, QR poster, due-date reminders, and partner attribution gaps. All regulatory fields and URL acceptance provisional pending original circulars. Existing seeker MVP protected. No medicine ordering, prescription routing, quotation, checkout, payments or fulfilment in WPN. Audit legacy route exposure before release. No live database or deployment modified.
