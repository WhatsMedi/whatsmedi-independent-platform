# Gate 5 category/service binding — local release manifest

## Immutable local artifact

- Path: `supabase/migrations/20261104190000_whatsmedi_gate5_category_service_binding.sql`
- SHA-256: `69D15B7B494B80D8549BBC9AB970A49615106F7586593A18C143664C3F14FF7A`
- Status: **local PGlite validated only**. It has not been applied to a hosted
  project and is not authorized for production.
- Relationship: follows the already-applied, checksum-pinned provider-action
  contract `20261104153000_whatsmedi_provider_request_actions.sql`
  (`CCA7A64DC82E37DB0DED7F0DFC2788C076C75935AFB34F891E9C66DC6659B885`).

## Additive objects

- `public.whatsmedi_provider_category_service_policies`: versioned,
  append-only policy records for a canonical provider type/service/specialty.
- `public.whatsmedi_provider_service_bindings`: independently reviewed,
  revocable history of the exact provider-service policy binding.
- `public.whatsmedi_bind_provider_service_policy(...)`: server-only,
  idempotent independent-review binding authority.
- `public.whatsmedi_provider_category_request_action(...)`: server-only action
  wrapper deriving request → supply slot → service → binding → verified profile
  → current policy before calling the approved provider-action RPC.

No table, policy, function, grant, or data object is removed or altered
destructively. Policy revisions are inserted as new rows; a new binding
supersedes an earlier one by recording a revocation reason and actor.

## Security conditions proved locally

- Functions are `SECURITY DEFINER` with
  `search_path = pg_catalog, public, pg_temp`.
- Tables have RLS and are granted only to `service_role`; `PUBLIC`, `anon`,
  and `authenticated` cannot execute the binding or action functions.
- An owner/admin reviewer must be distinct from the provider owner.
- The wrapper derives, rather than accepts, account, provider type, service,
  binding, policy version and consent purpose.
- An unconfigured specialty, stale policy, absent/revoked binding, foreign
  tenant request or suspended/unverified profile fails before the underlying
  action function can emit an interaction, event, command or state change.
- Policies cover only the named codes in the migration. `SPECIALTY_CARE` is a
  closed specialty list; it is not a broad clinical privilege.

## Local validation

`src/whatsmedi/carenetwork/gate5.test.ts`: **31/31 passed** using PGlite.
The suite covers Imaging, Optical, Physiotherapy, Nursing and named Specialty
success paths; independent binding; self-binding denial; browser-role RPC
denial; category spoof/unknown-specialty denial; cross-tenant denial;
suspended profile and revoked-binding denial without mutation; stale-policy
denial and reviewed rebind recovery; idempotency; consent; clarification;
status; completion; audit and restart behavior.

Related route, policy, workflow, registry, seeker-return and Health OS suites
are recorded in `SEEKER_INTERNAL_CAPABILITY_MATRIX_20261105.md`.

## Required separate hosted release gate

Before any hosted application:

1. Recompute and require the exact checksum above.
2. Read-only preflight the designated non-production project for required
   base tables, functions, RLS and absence of conflicting object names.
3. Obtain explicit approval for this *new* migration; approval of the
   `20261104153000` action migration does not authorize it.
4. Apply as one tracked forward-only migration to an isolated non-production
   project only.
5. Read back function definitions, `proconfig`, execute grants, RLS and
   policy/binding rows. Run bounded synthetic category proof for Imaging,
   Optical, Physiotherapy, Nursing and named Specialty.

Recovery is forward-only: revoke/supersede a binding or append a policy
revision. Do not edit/delete policy history or roll back the approved action
contract.
