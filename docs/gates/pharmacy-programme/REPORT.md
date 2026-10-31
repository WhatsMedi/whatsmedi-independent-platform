# WhatsMedi Pharmacy continuous Gate 1–8 report

Release preparation: 2026-10-07–08. Repository: `C:\Users\pc\WhatsMedi\wacrm`. Branch: `medcaregpt-platform-20260922`. Inspected HEAD: `909c11762700b05e3824d0d014bf50a2c08fb849`. Changes remain uncommitted in the existing working tree; prior work and archives were preserved. The supplied brand pictures were not used or changed.

This is one continuous Pharmacy programme inside the shared WhatsMedi platform. Hosted and real-world certification remain explicit boundaries, not reasons to abandon later local work.

| Gate                 | Local result                                                                                                              | Certification still required                                                                                                               |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| 1 — Domain           | Retained local certification; original domain migration unchanged                                                         | Hosted migration and actual Supabase parity                                                                                                |
| 2 — Transaction      | Local API golden loop, order/reorder, prescription-only intake and confirmed delivery address; browser evidence in Gate 2 | Hosted authentication/Storage and staging browser parity                                                                                   |
| 3 — Continuity       | Local history, addresses, preferred pharmacy, family grant/revocation, consent withdrawal and fresh-review reorder proof  | Real identity/consent and reminder transport certification                                                                                 |
| 4 — Intelligence     | Governed factual assistance boundary and audited manual fallback; no automated business/clinical authority                | Approved live model/provider proof; automatic prescription OCR and clinical knowledge retrieval are not implemented/certified capabilities |
| 5 — Network          | Local owner application, private licence, independent five-check review, activation, directory, team and QR proof         | Actual licence/professional/location verification and hosted onboarding                                                                    |
| 6 — Protection       | Local persistent RLS/RBAC, shared CRM guards, MFA, private file, role/consent/replay and adversarial proof                | Actual JWT/PostgREST/Storage, deployment security and restore certification                                                                |
| 7 — Production       | Local production build and CI/operations preparation complete                                                             | Approved hosted installation, immutable deployment, HTTPS/domains, alerts, dependency and recovery proof                                   |
| 8 — Real-world proof | Synthetic exception scenarios, pilot metrics and sourced economics instrumentation built/tested                           | Authorised real pharmacy/customer pilot and actual deliveries/economics                                                                    |

No Pharmacy hosted migration, deployment, production data mutation, real healthcare transaction, live model call or outbound message occurred. The configured hosted project was not used as a test fixture.

## What changed

The retained Gate 1 domain still owns clinical and transaction state transitions. New programme SQL and server routes add owner onboarding, independent review, private uploaded-document lifecycle, family self-authorisation, continuity, durable jobs/outbox, attribution, measured economics and control visibility. Person, Auth, purpose-specific consent, canonical CRM contacts/conversations, Health OS documents, audit/events and command receipts are reused. There is no second CRM or disconnected customer database.

Four connected surfaces use the existing codebase: `/whatsmedi`, `/pharmacy`, `/pharmacy/partner`, `/pharmacy/admin`. Middleware maps the requested corporate/customer/partner/admin hosts while retaining existing CRM/auth/API routes. Private surfaces use request rendering and no-store headers. The PWA manifest and worker cache only public icon/manifest assets; ordering requires connectivity and private records are never cached by that worker.

Prescription-only intake is a pre-request workflow. The customer uploads a private file without typing a medicine; an assigned verified pharmacist prepares its list; the customer confirms; the existing domain creates and submits a normal classified request. That request still needs fresh pharmacist review, stock checking, quote, customer approval and the entire fulfilment graph. Unknown compliance classification remains a hold; OCR is not simulated. Customer-confirmed delivery addresses are immutable after approval and copied into the resulting order.

Onboarding reserves administration for the owner and requires a distinct pharmacist identity under the current single-role membership model. Verification now rejects an attempt to overwrite an existing administrator as a pharmacist. Combined owner/pharmacist workspace authority is not silently granted. Business location coordinates are optional and support nearby discovery when provided and verified.

Counter/pharmacist/customer actions retain their role boundaries. Control reviewers receive business verification data, not customer requests, orders, Rx or clinical support data. Operations access requires explicit control permission. Shared legacy CRM restrictive guards prevent a Pharmacy member using general contacts, conversations, messages or related legacy children to cross pharmacy scope; revoked membership does not restore broad access. Existing explicitly account-wide non-Pharmacy CRM authority is retained. Owner/admin MFA is enforced at Pharmacy server boundaries, shared account privilege checks and direct authenticated row/credential policies. Service-role credentials remain trusted server credentials, never browser credentials.

Private uploads have bounded bodies, MIME/magic validation, size/hash metadata, PENDING→READY state and a protected file route. Hosted reads mint short-lived signed access after role/consent checks and an access audit. Local tests exercise a private adapter and a synthetic Storage bucket schema; they do not certify real Supabase object policies or URL expiry.

Jobs cover quote expiry, refill surfacing, stuck-order attribution and durable notification staging. Claim/retry leases enforce principal ownership, bounds/backoff and patient communication consent. Sending remains disabled. Refill intervals come from a separately confirmed usage estimate, never a hardcoded clinical recommendation. Every reorder creates a new request and requires fresh evidence/review/quote/approval.

AI uses the existing governed tenant gateway and capability boundary. Assistance is factual draft material with provenance and mandatory human/pharmacist review, without approval, substitution, prescribing or dispensing authority. Model failure leaves manual operations available. No model or external knowledge provider was called in local proof. Hosted model/processor approval is separate.

## Verification and evidence

| Run                                 | Test files | Pass | Fail | Skip |
| ----------------------------------- | ---------: | ---: | ---: | ---: |
| Final Pharmacy + shared foundations |         56 |  311 |    0 |    0 |
| Preserved safe Gate 7 regression    |         17 |  155 |    0 |    5 |
| Prior-gate local regression         |          4 |   44 |    0 |    0 |

These suites overlap; totals must not be added as unique tests. The five safe-suite exclusions are the existing provider composition cases for HOSPITAL, DIAGNOSTIC_LAB, PHARMACY, HOMECARE and WELLNESS; the report does not hide them or claim their execution.

Typecheck and scoped source lint passed. The production build passed with synthetic Supabase/public URL, service key and encryption fixture values, avoiding hosted data calls. Existing Next.js middleware/Edge deprecation and parent lockfile warnings remain visible. Root `npm run lint` also traverses pre-existing release-candidate/generated archives; it was not used to label unrelated historical files as clean. Actual changed-source lint is recorded separately.

Earlier failed logs are retained: Windows sandbox child-process EPERM, initial shared CRM scope errors, the shared Auth transport lacking RPC/limit support, and a synthetic credential table missing RLS. Fixes strengthened or accurately exercised the intended checks; they did not remove the failing security assertions or weaken production guards. Final results supersede those attempts.

The persistent domain includes independent-process read-back and bilateral pharmacy RLS proof. The programme API suite on real isolated PostgreSQL performs onboarding and the customer→pharmacist→quote→approval→invoice→delivery loop, a second UPI-state reorder, unclear Rx/clarification, partial stock without substitution, out-of-stock, decline, expiry, cancellation, failed delivery/RTS, support, duplicate actions, family withdrawal, staff handover, job leases and audited economics. Synthetic references do not represent real payment or delivery.

Gate 2 browser evidence identifies the sessions and visible order/request outcomes. New features are distinguished from older browser evidence. All transaction business changes in browser/API E2E go through product commands, not developer SQL status changes. Direct SQL in adversarial fixtures creates controlled security subjects and injects test conditions only; that is labelled security testing, not a transaction E2E substitute.

Pilot metrics use pharmacy-attributed timestamps/IDs and India calendar days. North star: successfully delivered orders/day; secondary: repeat successfully delivered orders. Verification/go-live/first-request times, pharmacist response, conversions, fill/cancellation/failure rates, delivery timing, repeat/reorder and support load are available. Measured cost/recovery/payment/support/revenue fields require an audited source; contribution remains unknown until required inputs exist. Synthetic metrics are not real business results.

## Migrations and release identity

1. `20261007170000_whatsmedi_pharmacy_gate1.sql` — retained domain.
2. `20261007180000_whatsmedi_pharmacy_programme.sql` — programme extensions and RPCs.
3. `20261007190000_whatsmedi_pharmacy_storage.sql` — private bucket safety.
4. `20261007200000_whatsmedi_pharmacy_family.sql` — patient-controlled family access.
5. `20261007210000_whatsmedi_pharmacy_core_boundary.sql` — restrictive Core/MFA boundaries and required RLS preflight.

Gate 1 SHA256: `1a68b7617b6c80935a3eb8e2345a43639d968b9fbbf6f91883b600123f2a3f81`. The [manifest](evidence/release-20261008/source-manifest.json) snapshots 67 scoped source/configuration/migration files, including retained Gate 1 files and deliberate integration touchpoints; this is not a claim that 67 new files were created. It excludes unrelated dirty files, archives and secrets. Schema preflight must use the actual approved target and ledger; none of these migrations has been applied to hosted Supabase.

The CI workflow prepares lint/type/unit/integration/regression/build checks and does not deploy. It captures each runner's own stdout/stderr with failure-preserving Bash pipelines and uploads those logs, rather than relabelling committed local evidence as a new CI run. Remote CI has not been run. Production dependencies, backup/restore, job configuration and rollback are described in [operations](../gate-7/pharmacy/OPERATIONS.md). A procedure is not proof that recovery was executed.

## Owner boundary

The one [consolidated approval queue](APPROVAL-QUEUE.md) names the target, objects, risk, recovery and post-action proof for hosted installation, release/configuration, restore rehearsal, optional models/communications and the real pilot. Authorise these separately with their exact target/scope. No Git publication or destructive cleanup is implied.
