# ProviderVerse live readiness — 22 October 2026 IST

This is the current checkpoint; it supersedes the earlier missing-database and Vercel-project-access findings.

## Completed: mapped production database prerequisites

Production WACRM's configured NEXT_PUBLIC_SUPABASE_URL maps to existing project tyaittqixrzufrqbppqb. The configured integration account was resolved against that same database before staging the WhatsApp draft. No new database or account was created.

Applied the exact existing repository migrations in dependency order:

| Repository version | Migration | Result |
| --- | --- | --- |
| 20261015130000 | whatsmedi_universal_provider_activation | Applied |
| 20261015133000 | whatsmedi_provider_credential_review | Applied |
| 20261015151500 | whatsmedi_carecircle_m1 | Applied |
| 20261015160000 | whatsmedi_provider_security_lifecycle_corrections | Applied |

The migration tool initially assigned application-time versions. All four stored SQL statements were checked against exact source content using MD5 equality (a bookkeeping consistency check, not a security signature). A guarded atomic history update aligned those versions to the existing repository filenames, preserving SQL/name history and refusing missing, conflicting or different-content rows. Read-back confirms the four canonical repository versions. Do not reapply these migrations.

## Post-application checks

- Six tables exist: activation profiles, credential metadata, credential documents, CareCircle, memberships and invitations.
- Row-level security enabled on all six. Anonymous/authenticated direct table access denied; service role has the intended access.
- Eight activation/credential/verification/CareCircle RPCs exist. Anonymous/authenticated execute denied; service-role execute allowed.
- Credential bucket provider-credentials-private is private; limit 5,242,880 bytes; allowed types PDF/PNG/JPEG.
- Rolled-back live boundary checks prove activation and verification functions reject a non-service caller with Service boundary required.
- Returned security advisor set has no additions compared with the pre-application baseline. This does not establish overall production security acceptance.
- Historical HOMECARE and WELLNESS category codes remain intact. The current source/UI registry still has twelve configured categories; the database's fourteen codes do not mean fourteen operational workflows.
- No provider identity was created, credential approved, listing published, regulated service activated or message sent by this rollout.

## WhatsApp conversation staging

One existing-account draft: fe2f83f3-be5a-44cb-b787-079aa793347b. Name: WhatsMedi ProviderVerse. Status draft; execution_count zero. Read-back verifies 112 nodes, 60 business questions and twelve confirmation screens. A bidirectional SQL comparison confirms every staged node/config matches the committed template.

The template uses existing WACRM interactive buttons/list messages and flow_runs. It is not a published Meta native WhatsApp Flow form. Exact entry keywords: join provider, provider setup, provider support. It is assisted intake and support routing; daily topic selection does not execute operational services.

The live public.whatsapp_config table still has zero rows. Existing Meta NKHC/WhatsMedi number configuration and token must be restored or entered through the secure existing configuration path. No account/number registration was changed. No access token is requested in chat.

## Vercel and source status

Project and deployment inspection works with the connected account's default scope. Explicit team-scoped calls still fail. Existing website and WACRM projects are reused. Production deployments were CLI uploads with no Git commit recorded; source-file responses are truncated, so complete deployed/local source reconciliation remains open.

Latest website lifecycle preview: https://whatsmedi-home-public-review-ir1xg5jwf-drsmhealth-2137.vercel.app/providers . Deployment dpl_4gqXKBtj6khJ8fTZsCSd1wj5rZRa is READY from ccb2228f2ba9068e16e7c943db128474556d2380. It is not a production promotion. Automated protected-URL access is blocked at Vercel read_protection_bypass; protection settings are unchanged.

## Source acceptance

CI on ccb2228f2ba9068e16e7c943db128474556d2380 passed: https://github.com/WhatsMediHQ/wacrm/actions/runs/39687494624 . Isolated provider acceptance passed: https://github.com/WhatsMediHQ/wacrm/actions/runs/39687494607 . Previous application head 201937056519b0d0bd0ea4b155d7f7f42a495168 passed 1,577 tests, including seventeen provider-conversation tests, plus lint, TypeScript and production build. Local latest page validation: fourteen pages, twelve handoffs, 373 links/assets.

These tests use disposable identities/fixtures. They do not approve real providers or prove real fulfilment.

## Remaining live completion

1. Reconcile existing deployed and unpublished Windows source before promoting a WACRM build.
2. Configure the existing authorised WhatsApp transport securely; verify signed inbound and approved outbound on the existing number.
3. Verify real authenticated registration, private upload/storage, independent reviewer access and activation-state read-back against the new schema.
4. Enable the staged conversation only after its account/keyword/routing checks and channel validation; do not duplicate the draft.
5. Connect and prove provider-specific capacity, staff assignment, delivery, authorised documents, applicable payment/reconciliation, seeker outcome verification and consented follow-up/record updates.
6. Complete a real provider service loop, evidence and economics before expanding operational categories.

Recovery posture: these are additive tables and restricted RPCs. Keep the conversation draft inactive while application/channel issues are resolved. Preserve credential and CareCircle history; use forward corrections rather than dropping tables or rewriting provider verification decisions.
