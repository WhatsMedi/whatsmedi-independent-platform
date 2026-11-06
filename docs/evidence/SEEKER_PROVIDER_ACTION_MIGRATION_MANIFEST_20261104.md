# Provider-action contract migration manifest

- Migration: `supabase/migrations/20261104153000_whatsmedi_provider_request_actions.sql`
- SHA-256: `CCA7A64DC82E37DB0DED7F0DFC2788C076C75935AFB34F891E9C66DC6659B885`
- Target: approved isolated synthetic Supabase project `kcwfjvyjpypysxqznqnc`.
- Tracked remote migration: `20261104180312_whatsmedi_provider_request_actions`.
- Scope: the exact checksum above was applied through the authenticated migration mechanism. No other migration, production deployment, public collection, or live transport activation is implied.

## Applied hosted migration evidence

- Read-only preflight confirmed the prerequisite request, supply, identity,
  event, message, conversation, and contact-mapping objects existed with the
  required server-only helper dependencies.
- Read-only post-application verification confirmed the interaction table has
  RLS enabled; the action, clarification-reply, and provider-inbox RPCs use
  `SECURITY DEFINER` with `search_path = pg_catalog, public, pg_temp`; and
  `PUBLIC`, `anon`, and `authenticated` have no execute grant while
  `service_role` retains the required server-side grant.
- `SUPABASE_SERVICE_ROLE_KEY` remains a server-only credential. No
  `NEXT_PUBLIC_` credential was introduced.

## Additive objects

- `public.whatsmedi_provider_request_interactions` — server-only, account/request/person/provider-bound clarification and reply records.
- `public.whatsmedi_provider_request_action(...)` — only `ACCEPT`, `REJECT`, `REQUEST_CLARIFICATION`, `UPDATE_STATUS`, and `COMPLETE`.
- `public.whatsmedi_seeker_reply_to_provider_clarification(...)` — server-derived seeker reply bound to the original conversation/contact/person mapping.
- A replacement `public.whatsmedi_provider_inbox(...)` projection that returns only the authorised provider's own interaction.

## Security invariants

- `security definer` functions use `search_path = pg_catalog, public, pg_temp`.
- Every new function revokes `PUBLIC`, `anon`, and `authenticated`; only `service_role` may execute.
- The interaction table has RLS enabled and grants only `service_role`.
- Provider account validation precedes provider ownership lookup; requester identity is rechecked against the original conversation and account-owned contact mapping.
- Consent, active subject, current version, state transitions, idempotency key, reservation expiry, and command-payload equality are revalidated inside the database.
- Health OS events contain an interaction ID/status only; question and reply content remain in the restricted interaction record.
- The seeker-return adapter reads a reply only through its immutable child interaction, scoped to the same account, request, person, provider, and parent clarification.

## Current local validation

- `npx vitest run --config vitest.universal-offline.config.ts` over the 13 seeker/provider action, return-path, policy, workflow, and release-control suites: **106/106 passed**.
- The local PGlite fixture proves clarification/reply restart readback, idempotency, cross-tenant denial, stale-version denial, revoked-consent denial, revoked-staff denial, terminal-state denial, completion audit lineage, and rejection of forged or unconfigured provider categories.
- `npm run typecheck`, scoped ESLint, and the Zero-WACRM runtime scan passed. The isolated production build emitted `BUILD_ID=nSP2iHS0hxTrc0_4izA57`.

## Local-only category/service boundary

`supabase/migrations/20261104190000_whatsmedi_gate5_category_service_binding.sql`
is a separate, forward-only **local-only** follow-on migration with SHA-256
`69D15B7B494B80D8549BBC9AB970A49615106F7586593A18C143664C3F14FF7A`.
It makes the application call a wrapper which derives
request → supply slot → provider service → independently reviewed binding →
verified activation profile → versioned category policy. It is not applied to
the hosted project and therefore category-specific hosted certification is not
claimed here.

## Required separate approval before hosted application

1. Founder approval of the follow-on category/service migration checksum and
   a separate non-production remote preflight/application run.
2. A fresh hosted synthetic category-specific run for Imaging, Optical,
   Physiotherapy, Nursing, and a named Specialty after that migration is
   applied.
3. Category-specific operational/legal approvals before any public or live
   capability is enabled.

No remote DDL, remote data write, production deployment, or live WhatsApp transport action is authorised by this manifest.
