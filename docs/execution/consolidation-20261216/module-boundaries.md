# Canonical module boundaries — 16 December 2026

Original WACRM is preserved verbatim at `original-wacrm/`, upstream commit 80c3f9a1aecdaf21b98311f230fdaaaec7d85f7d, tree bc4150ba35265f016750a676d0ee26a3e8b633d2. The archive is not a second application or deploy target. Do not edit it. Original MIT licensing and attribution remain intact.

## Integration branch snapshot
At 183fabf2e8db1b001374c21a9332b518c460c94d (excluding original-wacrm), 3,946 blobs: 422 unchanged upstream paths, 80 modified upstream paths and 3,444 additional paths; one upstream example environment file absent outside the archive. These counts differ from the earlier default-branch snapshot because they concern a different branch. Additional paths include extensive documentation and evidence, not just code.

## Active ownership boundaries (existing paths)
| Area | Source paths |
|---|---|
| Core and identity | src/whatsmedi/identity, health-context, action-engine, build-control |
| Intelligence | src/whatsmedi/agent-runtime, ai-gateway, ai-builder, health-ai, health-os, medcaregpt |
| Seeker and care | src/whatsmedi/health, early-access, carenetwork, health-os |
| Pharmacy | src/whatsmedi/pharmacy, pharmacy-bridge, pharmacy-network, pharmacy-v83 |
| Provider ecosystem | src/whatsmedi/provider-experience, marketplace, carenetwork |
| CRM and messaging | src/whatsmedi/crm, messaging, integration; shared legacy-compatible routes under src/app and src/lib |
| Website | src/whatsmedi/website, seo, public; separately preserved apps/master-website |
| Operations and shared infrastructure | src/whatsmedi/operations, src/lib, src/components, supabase, tools, scripts |
| Historical evidence | docs; original-wacrm |

Preserve existing Next.js routing, @/* alias, import paths and migration chronology until dependency-tested relocation is possible. Do not create parallel copies of active source. The archive is excluded from root TypeScript, ESLint, Prettier, Docker context and Vercel upload. Root Vitest uses src-only discovery in the inspected config. Other scanners and fresh CI/build still require validation. This is not a claim of runtime separation or deployment.

Seven Picks repositories are outside scope.
