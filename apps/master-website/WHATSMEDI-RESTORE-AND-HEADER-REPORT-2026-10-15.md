# WhatsMedi restore, fixed-header and route audit — 2026-10-15

## Source of truth and local operation

| Item | Status | Evidence |
| --- | --- | --- |
| Public website source | ALREADY CORRECT | `src/` is the existing recovered public-site source. |
| Preview server | ALREADY CORRECT | `tools/whatsmedi-route-aware-preview.py` serves existing source files only, supports clean routes, and explicitly does not connect WACRM, APIs, Supabase or production infrastructure. |
| Local availability | FIXED / VERIFIED | `http://127.0.0.1:3010/` and `/pharmacy-marketplace/` returned HTTP 200. |
| Reusable startup | FIXED | `Start-WhatsMedi.ps1` checks port readiness, starts the existing route-aware server only when necessary, verifies HTTP 200, and opens the local URL in Chrome unless `-NoBrowser` is used. No Windows startup task was created. |
| WACRM integration | NOT VERIFIED / UNCHANGED | No public-site evidence required a WACRM change. No WACRM files, records, APIs, payments, prescriptions or customer data were touched. |

## Header implementation

The active preview decorates each public document with one `wm-global-shell.js` instance. That shell supplies the approved logo, super header and main header once per page, while `wm-master-home.js` owns interaction behavior.

Changes are additive:

- `src/wm-master-home.js` now measures the real rendered super-header and main-header heights with `ResizeObserver`, then updates `--wm-super-header-height`, `--wm-main-header-height`, and `--wm-header-stack-height` on viewport and page lifecycle changes.
- `src/wm-master-home.css` keeps the support bar sticky at `top: 0` and the main header sticky immediately below the measured support-bar height.
- Existing `style.css` and `home-final.css` retain matching fallbacks for routes viewed outside the route-aware preview.
- Scroll padding and target margins use the same measured stack height, preventing anchors from hiding beneath the headers.

## Modified files and rollback

| File | Change |
| --- | --- |
| `src/style.css` | Additive legacy fixed-stack fallback and anchor clearance. |
| `src/home-final.css` | Additive modern public-page fixed-stack fallback and anchor clearance. |
| `src/wm-master-home.css` | Additive homepage/universal-shell sticky-stack styling. |
| `src/wm-master-home.js` | Dynamic header-height measurement via `ResizeObserver`. |
| `Start-WhatsMedi.ps1` | New idempotent local-launch script. |

Backups:

- `src/backups/global-fixed-header-20261015-121326/` — original `style.css`, `home-final.css`, `wm-master-home.css`.
- `backups/global-header-and-launcher-20261015-123231/` — original `wm-master-home.js` and `wm-master-home.css` immediately before the dynamic-offset change.

Original SHA-256 values from the second backup:

- `wm-master-home.js`: `D9CECFBA6AC608FB6B6CB24092F56520F62D8FBFFA1C18606BC596C9EC4000CC`
- `wm-master-home.css`: `C6D16E872038A05C694C7C9D4AEDFEBE70402123EDF156CA257860BDE111A2BB`

## Tests actually executed

| Test | Result |
| --- | --- |
| Route-aware preview built-in self-test | PASS — 14 clean-route cases, 7 negative/security cases, brand-head regression checks. |
| Launcher idempotence (`Start-WhatsMedi.ps1 -NoBrowser`) | PASS — reused/verified local preview with HTTP 200. |
| Homepage HTTP request | PASS — HTTP 200. |
| Pharmacy Marketplace HTTP request | PASS — HTTP 200. |
| Sitemap route audit | PASS — 18/18 listed routes returned HTTP 200. |
| Chrome homepage opening | PASS — opened at `http://127.0.0.1:3010/`. |
| Chrome real-scroll header test | PASS — after PageDown, super header remained at 0px and main header at 36px; no overlap. |
| Responsive Marketplace checks | PASS — 360, 390, 768, 1024 and 1440px: no horizontal overflow, both headers sticky, menu control present, stack measured at 106px mobile and 114px tablet/desktop. |
| CSS structural balance | PASS — modified CSS files had matching opening and closing brace counts. |

## Route and link audit

All 18 sitemap routes are served successfully by the route-aware preview. A broad static scan found 112 unique local links.

## P1 completion — public-link recovery and regression

Two terminally corrupted legacy href fragments were recovered after inspecting their intact surrounding copy, existing navigation, and the route-aware map. Both files had stopped in the middle of their final anchor; the recovery retains all surviving source content and replaces only the corrupt tail with the verified public destination and the smallest valid closing markup. No bulk content rewrite occurred.

| Source file | Recovered link | Destination evidence | Result |
| --- | --- | --- | --- |
| `src/support.html` | Request / prescription support card | The same page's intact “Browse All FAQs” CTA resolves to the FAQ page. | `href="/faq"`; local preview and browser accessibility tree confirm the rendered Browse FAQs link. |
| `src/disclaimer.html` | WhatsMedi Pharmacy footer link | The same page's intact primary navigation has the verified WhatsMedi Pharmacy route. | `href="/pharmacy"`; local preview returns HTTP 200. |

P1 backups and original SHA-256 values:

- `backups/p1-link-repair-20261015-124316/` — `support.html` (`3FF26C185D33E0F6828BD13464C1D3B933C0816A72B2F2E9A76E4664B6CE44B8`) and `disclaimer.html` (`9D81A398DBB81EEC62EE4DDCB12A4942380598027365E54196E4601698C5DFBA`).
- `backups/p1-report-20261015-124805/` — original implementation report, SHA-256 `67C0EF638426E669BA6AD466E0125B8216A2BF625B2AFE05E68A6EF7E7985365`.

Post-repair SHA-256 values:

- `src/support.html`: `B94BEC9C4602EB0AAE09E0105E7C8BA24CE4BEE44977118905F98CD3DD2E45A7`
- `src/disclaimer.html`: `63ADC53BC1E5977A1E75E3D95B954923B078BB4389B4D863C28BA4E78B439FD2`

P1 regression evidence:

| Test | Result |
| --- | --- |
| Repaired support, disclaimer, FAQ and pharmacy URLs | PASS — all returned HTTP 200. |
| Route-aware built-in checks | PASS — 14 clean-route cases, 7 negative/security cases, brand-head checks. |
| Sitemap public-route crawl | PASS — 18/18 routes returned HTTP 200. |
| Linked local asset crawl | PASS — 50 local stylesheet, script, font and image assets returned HTTP 200. |
| Hosted preview-only telemetry assets | LIMITATION — `/_vercel/insights/script.js` and `/_vercel/speed-insights/script.js` return 404 from the local Python preview, which does not emulate Vercel's hosted telemetry endpoints. No production asset was changed. |
| Browser render of repaired support page | PASS — the new FAQ link is exposed and actionable in the rendered accessibility tree; the inherited super header and main header render together. |
| Responsive header widths | PRESERVED — P0's browser checks at 360, 390, 768, 1024 and 1440px remain applicable because P1 did not alter header HTML, CSS or JavaScript. |

Rollback: replace `src/support.html` and `src/disclaimer.html` with their counterparts in `backups/p1-link-repair-20261015-124316/`; replace this report with the copy in `backups/p1-report-20261015-124805/`. Restart the local preview if it was already open.

| Route | Status | Reason / next action |
| --- | --- | --- |
| `/faq.htm…` and `/pha…` | FIXED | Recovered as `/faq` and `/pharmacy` respectively; source corruption no longer exists. |
| `/med-routine` | BLOCKED | Navigation configuration labels it as non-live (`D`); no corresponding public document exists. Decide whether to add the approved route or intentionally redirect it to Refill. |
| `/partner/orders/WMR-00491/review` | NOT VERIFIED | Preview-only partner dashboard deep link; requires an authenticated/real partner route rather than a fabricated static page. |
| `/pharmacy/request/WMR-20261007-00491` | NOT VERIFIED | Request-state route must be backed by the real protected workflow; no fake transaction page was created. |

## Remaining work

| Priority | Status | Item |
| --- | --- | --- |
| P0 | FIXED | Local website availability, idempotent launch, clean-route serving, global dual sticky headers and responsive header behavior. |
| P1 | PARTIALLY FIXED | Corrupted legacy href attributes recovered. Medication Routine remains deliberately non-live pending an approved destination decision. |
| P1 | NOT VERIFIED | Authenticated pharmacy, partner, account and transaction routes require safe integration evidence before changes. |
| P2 | SAFE NEXT | Resolve the configured-but-non-live Medication Routine destination, then conduct a content-level typography/card/form review and add production-host telemetry verification; do not change protected workflows without backend acceptance evidence. |

No deployment, commercial activation, backend migration, WACRM modification, payment operation, prescription operation or live transaction was performed.
