# Historical Vercel source consolidation — 2026-11-03

## Authorized source

- Project: `whatsmedi-home-public-review` (`prj_D7mdDXOyNyr5azjWNmD0koVKN1O6`)
- Deployment: `dpl_CKpMAPqBchSW9xkkHRu2QtzR5MU9`
- Source: Vercel CLI deployment, `READY`, created by `drsmhealth-2137`.
- Access method: authenticated, read-only Vercel deployment-file API.

## Manifest coverage

The deployment source manifest contains **1,984 files**. Its content-addressed
file identifiers are SHA-1 values supplied by Vercel. Of these, **716** are
backend candidates beneath `src/src/` with a `.ts`, `.tsx`, or `.sql` suffix.
Every one of those 716 paths has a corresponding canonical path. The final
content-addressed SHA-1 comparison reads **646 byte-identical** canonical
counterparts and **70 content deltas**. Two of those deltas (the inbound
WhatsApp webhook implementation and its regression test) are now reconciled
intentional canonical differences, leaving **68** still requiring
behavior-level review.
The deltas include current dirty canonical work, the already-integrated
MCG-003 boundary, and frozen-page or route changes; none is safe to overwrite
merely to restore historical bytes. This is path and content-address coverage,
not a claim of full semantic equivalence for the remaining 68 deltas.

## SHA-256 content checks

| Deployment path | Deployment SHA-256 | Canonical result |
| --- | --- | --- |
| `src/src/whatsmedi/agent-runtime/governed-whatsapp-command-bridge.ts` | `5151A41AC2A44913E3AA019D4FA10459F96FD9A247F38266C38B2FA15D72414A` | byte-identical |
| `src/src/whatsmedi/health-os/service.ts` | `0D5A234F1E8CC8EE8E5626AAEC3710F6219D9D19BC0AF25F84AC2812DC683825` | byte-identical |
| `src/src/whatsmedi/health-os/supabase-repository.ts` | `41896D81382787455CDA62A04760F6BF6322C6324E1C03006944466D191E52E0` | byte-identical |
| `src/src/app/api/v1/health-os/route.ts` | `EF9D6F48695CF6079C073C6437D2E2E56059A8B1C89309518C9B2969B435EE1C` | byte-identical |
| `src/src/app/api/whatsapp/webhook/route.ts` | `22559EB9D9EA3E81E1E4A281C293B018A2D309253A08679FCEFF43C572B5D722` | reconciled: canonical retains a stricter durable-intake/retry boundary |
| `src/src/whatsmedi/provider-experience/service.ts` | `9FDFD7F99469F3298704A0B4F6790408032656AC212361010A769D09D080DC98` | equivalent; canonical adds an internal-only handoff guard |
| `src/apps/master-website/tools/provider-lifecycle.json` | `F17078E6400E4008D52BF6EB117C9875E27386D38EE3F8D9FBB0CF48B34D11A5` | already tracked as PVR-001 |

The remote webhook and canonical webhook expose the same `GET`, `POST`, and
`maxDuration` exports and both include signature handling. Behavior review of
remote file UID `9fd5c2c2d09849012ef8cdc30a3ada6c22fd9599` found that it
acknowledges before processing and swallows durable-intake failures. Canonical
now waits for the durable message receipt and returns `503` plus `Retry-After`
if that receipt cannot be committed; subsequent redelivery is idempotent.

## Result

No new backend module was copied. The current MCG-003 durable proposal
lifecycle is the safe backend integration in this consolidation batch; the
deployment corroborates that core governed Health OS and WhatsApp command
boundaries are already canonical. The exact MCG-003 migration checksum is
`199A721B50D4CFDDCEA0E8CC2C165FA3BC8AF889A76DAF5C243777083E10B24E`.

The durable webhook reconciliation is covered by the actual route regression
suite with a disposable on-disk PGlite receipt store: forced receipt failure
returns retryable `503` with zero receipts, the same database is reopened,
and three concurrent replays still produce one receipt and one downstream
dispatch. An unbound foreign phone and a forged signature produce no receipt
or downstream effect. The canonical webhook SHA-256 after reconciliation is
`8905D66F7C1DD3D159E7097CC7E405B1278405052D71FA342323974C1A9C8B59`.

## Canonical Gate 5 recovery correction

The actual signed seeker request path is the WhatsApp webhook's
`/health supply.appointment` branch, which calls `handleSignedGate4Inbound`
in Gate 5 mode. `CareEpisodeJourney` remains a separate in-memory demo
composition and is not this durable request path. A local PGlite fault test
found that a provider request committed by `create_whatsmedi_gate5_appointment` could
remain `executing` if its RPC response or the later status projection was
lost. The retry previously returned `requires_human`, correctly avoiding
a duplicate provider write but not completing the already-proven request.

`20261103180000_whatsmedi_gate5_recovery.sql`
(`463E49C78E75673ABE67187C129CD6C12EE810146D27276C6339EA4D0E0DA6D8`)
adds one server-only, forward-only local reconciliation RPC. It accepts only
an execution ID and reconstructs its terminal result from the locked
execution, reserved request and matching appointment; it accepts no provider,
tenant, actor, or result values from the retry. The runtime invokes it only
after the existing durable claim returns `in_progress`. Missing/mismatched
rows remain fail-closed, and the initial provider insert is never retried.
No remote DDL was applied.

The PGlite Gate 5 suite now proves three fault boundaries: a provider-request
insert failure rolls back to a replayable failed result with zero requests;
a committed provider-response loss and a post-commit status-projection failure both
restart and recover to one completed request. The provider inbox contains one
request only after finalization, and a foreign tenant is denied with zero
foreign request rows. Gate 5: 22/22; combined webhook, Gate 4 and Gate 5:
67/67.

## Current complete manifest triage

The authorized manifest was re-read after the webhook correction. Of the 716
backend candidates, 646 are byte-identical, 48 are protected by existing dirty
canonical work, and 22 are clean comparison candidates. The clean candidates
were retrieved one-by-one and compared at their public TypeScript export
surface: none contains a source-only export missing from canonical. Canonical
adds guarded public-provider helpers and homepage metadata; frozen-page and
existing authorization behavior were retained rather than overwritten.

Of the 1,268 non-backend artifacts, 1,017 are byte-identical, 15 have content
deltas, and 236 have no canonical counterpart. The 236 are 234 historical log
files, one exit marker, and one `.example` file; none is a runtime asset or a
safe migration candidate. The non-backend deltas consist of one legacy static
page, configuration/package/i18n/style files, two existing dirty evidence or
package files, and three historical SQL migrations. The SQL remains release
gated; no cloud DDL was attempted. None is copied merely to restore historical
bytes.

All 70 backend content deltas now have a path-level disposition: the 20 clean
comparison candidates expose no source-only TypeScript export, the accepted
provider-service pair retains a stricter canonical guard, the frozen homepage
is unchanged, and all 48 dirty candidates are recorded in
`VERCEL_DIRTY_BACKEND_REVIEW.md` with their historical UID, HEAD/index/current
hashes, behavior change, and closure recheck. Four local fixture-compatibility
defects found by that review were corrected and covered by the focused suite.
This remains a behavior-level reconciliation record, not a claim that a hash
or export comparison alone proves complete semantic equivalence.

Full per-file SHA-256 coverage of all 1,984 artifacts has not been generated:
the authorized Vercel surface exposes content one file at a time and has no
bulk source archive/checksum endpoint. The Vercel manifest itself remains the
complete accessible path and SHA-1 provenance inventory. The 646 backend
SHA-1 matches prove exact content identity; their canonical SHA-256 values can
be treated as the corresponding remote content hashes if a full export is
founder-authorized later.
