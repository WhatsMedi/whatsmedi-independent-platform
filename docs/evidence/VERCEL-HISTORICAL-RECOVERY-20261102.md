# Vercel historical recovery — 2026-11-02

## Canonical target

Project `whatsmedi-independent-platform`
(`prj_Ckfc9dtFt2kTZdfaNIjCIJXcwxmb`) is the only deployment target used for
this recovery. Its latest deployment is READY at
`whatsmedi-independent-platform-kygyyhpq2-drsmhealth-2137.vercel.app`, with
SSO protection enabled for all deployments.

## Authorized historical projects reviewed (metadata only)

| Project | Latest deployment | State | Decision |
|---|---|---|---|
| `whatsmedi-home-public-review` | `dpl_CKpMAPqBchSW9xkkHRu2QtzR5MU9` | READY | reference only; canonical routes already represent approved homepage/provider structure |
| `whatsmedi-launch` | `dpl_4SwUwxzsgacdvYYbRZq4VvTb7jxC` | READY | reference only; no source delta promoted |
| `whatsmedi-hero-refinement-preview` | `dpl_63RtRFeV8wMWPMLVtyGHzozg13P5` | READY | visual reference only; current homepage architecture is authoritative |
| `whatsmedi-conversation-demo-30oct` | `dpl_Gwx6T6VJiPQBfBxxXohEbU724RxK` | READY | conversational reference; governed contracts already exist in canonical source |
| `whatsmedi-digital-twin` | `dpl_DNhXUDZiuVMhhWDiPfQSTjNQ8Bax` | READY | reference only; no verified independent backend delta |
| `whatsmedi-v1` | `dpl_FH3be9CEsS5wFQXDEWA5LEQs7vjo` | ERROR | not promoted |

The historical WACRM project was excluded from inspection and remains outside
the canonical runtime boundary.

## Canonical route coverage

The independent source currently contains the approved route families for:

- homepage, products, solutions and MedCareGPT;
- eight seeker journey entry points;
- the frozen fourteen-provider taxonomy;
- provider workspace, appointments, follow-ups and Health OS;
- pharmacy routes, early access, signup/login and MediMitra;
- governed API, CRM, WhatsApp and action contracts.

No historical deployment metadata identified a missing approved route that can
be safely copied without introducing a duplicate architecture or unverified
backend dependency.

## Verification

- Website/navigation regression: 5 files, 19 tests passed using the offline
  synthetic Vitest configuration.
- Direct unauthenticated HTTP/browser checks against protected deployments:
  NOT VERIFIED because Vercel SSO requires an authorized browser session.
- No deployment, DNS, database, source asset or production change was made.
