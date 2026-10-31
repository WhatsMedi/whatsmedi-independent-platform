WhatsMedi — EXISTING MASTER WEBSITE: LOCAL ROUTE FIX

Scope: This is a local development server, NOT a production deployment or backend connector.
Problem: the Python static server on 127.0.0.1:3010 serves clean routes such as
/find-pharmacy and /partner/onboarding as 404, and exposes a directory listing at
/pharmacy-marketplace/, even though the existing source inventory contains
find-pharmacy.html, partner/onboarding.html, pharmacy-marketplace.html, etc.

Provided file: whatsmedi-route-aware-preview.py

What it does:
- Maps /find-pharmacy -> existing find-pharmacy.html.
- Maps /refill -> existing refill.html.
- Maps /partner/onboarding -> existing partner/onboarding.html.
- Maps /pharmacy/upload -> existing pharmacy/upload.html.
- Maps /pharmacy-marketplace/ -> existing pharmacy-marketplace.html, NOT a directory listing.
- Maps /pharmacy/order -> existing pharmacy/order/index.html.
- Supports query strings and deep links.
- Never returns homepage as a false 200 for a missing page.
- Denies dotfiles, private backup folders, arbitrary directory listings and /api/*.
- Never contacts Supabase, WACRM, production or live services.

For CODEX (not the user):
1. Place this file OUTSIDE the website deployable src directory, for example in the
   existing project's non-public tools/ directory; preserve all existing files.
2. Run `python whatsmedi-route-aware-preview.py --self-test` first.
3. Identify the current owner of port 3010. Only stop/replace it if it is the verified
   website's static preview process. Do not touch unrelated sessions.
4. Launch, replacing the root with the EXISTING path (no new website):
   python whatsmedi-route-aware-preview.py --root "C:\Users\pc\WhatsMedi\whatsmedi-home-public-review-recovered\src" --port 3010
5. Test every existing linked route in desktop/mobile browser. If files are missing or
   broken, fix the actual route, link or page rather than returning fake 200s.
6. Do not copy this server into production deployment. Independently ensure the existing
   Vercel project clean-url/rewrite behavior matches source file routing.
7. Separately connect the real website functionality to WACRM:3111 through the approved
   secure continuation, consent, pharmacy selection and prescription contracts.

Acceptance:
- Clean link routes load the correct existing page (not home page), no 404/dir listing.
- API failure is NOT hidden or mocked as success.
- UI -> WACRM -> authoritative isolated DB -> workflow -> authorised status is separately
  tested before anyone claims E2E functionality.
