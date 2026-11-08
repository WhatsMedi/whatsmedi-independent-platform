# Eligibility runtime call-site inventory

| Call site | Classification | Canonical path |
|---|---|---|
| `CareEpisodeJourney` provider eligibility | CANONICAL_ALREADY | `src/whatsmedi/carenetwork/care-episode-journey.ts` |
| Provider referral journey eligibility | CANONICAL_ALREADY | `src/whatsmedi/carenetwork/provider-referral-journey.ts` |
| Service request contract eligibility | CANONICAL_ALREADY | `src/whatsmedi/carenetwork/service-request-contract.ts` |
| Marketplace `matchSupply` | LEGACY / source-specific RPC boundary | `src/whatsmedi/marketplace/service.ts` → `whatsmedi_marketplace_match` |
| Hyperlocal radius/rematch simulation | LEGACY_READ_ONLY | `src/whatsmedi/health-os/hyperlocal-orchestration.ts` |
| Runtime shared evaluator | CANONICAL_ALREADY | `src/whatsmedi/provider-experience/provider-eligibility-runtime.ts` |

No active duplicate was removed because the existing CareNetwork contracts carry distinct persisted eligibility models. The shared runtime boundary is the migration target for future adapter wiring.

The Marketplace RPC does not currently return the canonical availability/serviceability inputs required for safe application-side re-evaluation; post-filtering it would create an unsafe duplicate decision. This remains a documented migration blocker.
