# WhatsMedi Brand Route Inventory

This inventory is generated from the canonical `src/app` route tree and shared UI sources.

## Visible route surfaces

All `page.tsx`, `layout.tsx`, `error.tsx`, `not-found.tsx`, and `loading.tsx` modules outside `src/app/api` inherit the shared WhatsMedi identity through the root layout and shared navigation components. Product, seeker, provider, pharmacy, authentication, MedCareGPT, developer and dynamic route variants are included in the route-wide regression test.

## API-only exclusions

`src/app/api/**` modules return data or protocol responses and intentionally do not render a visible logo. They are excluded from visible-logo assertions while remaining covered by the same root metadata and runtime security checks.

## Canonical surfaces

- Master artwork: `/brand/master/whatsmedi-full-original-proportions-transparent.png`
- Website header wordmark: `/brand/website/whatsmedi-header-light-1600x400.png`
- Approved infinity symbol: `/brand/icon/whatsmedi-infinity-symbol-transparent-original.png`
- Favicon: `/brand/favicon/favicon.ico`
- Apple/PWA icons: `/brand/pwa/*`
- Open Graph image: `/brand/social/whatsmedi-open-graph-1200x630.jpg`
- Registry: `src/whatsmedi/website/brand-assets.ts`

Changes to these assets or the pinned checksum require explicit founder approval under `BRAND_LOCK.md`.
