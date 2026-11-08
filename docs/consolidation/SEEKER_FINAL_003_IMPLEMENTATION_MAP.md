# Seeker final experience implementation map

This map prepares the final seeker navigation without activating a new shell. It reuses the current authenticated continuity, Ask WhatsMedi, and journey surfaces.

| Surface | Existing source | Backend / persisted truth | Missing dependency | Reusable component | Security boundary |
|---|---|---|---|---|---|
| Ask | `src/app/api/seeker/turn/route.ts`, `src/whatsmedi/medcaregpt/seeker-turn.ts` | persisted seeker turn context plus authorised continuity sources | hosted actor proof | existing Ask/turn route and continuity service | authenticated seeker; no report/diagnosis inference |
| Today | `src/app/api/seeker/continuity/route.ts`, `src/whatsmedi/carenetwork/seeker-continuity.ts` | journeys, follow-ups, reports, outcomes, provider relationships | hosted persisted fixture | `ContinuityReadback` | authenticated person/account scope |
| Next | `seeker-continuity.ts`, `seeker-continuity-service.ts` | deterministic bucket/priority derivation | hosted readback proof | continuity snapshot and action metadata | source provenance required |
| My Health | `src/app/seekers/page.tsx`, Health OS repositories | authorised Health OS observations, reports and outcomes | approved hosted identity/fixture parity | existing seeker page and Health OS readers | person authorization and consent |
| My Care | CareNetwork journey/provider services | persisted journey, appointment, provider and follow-up records | complete provider relationship adapter | existing CareNetwork services | actor, account, person and provider scope |
| Family | `src/whatsmedi/health-os/caregiver-authority.ts`, `src/whatsmedi/health-os/supabase-caregiver-authority-repository.ts`, `whatsmedi_person_authorizations` | caregiver grant lifecycle: actor → recipient person → explicit permission scope → active grant → expiry/revocation; self access remains separate | hosted family fixture and continuity projection | `CaregiverAuthorityService`, existing authorization repository | never infer authority from CareCircle membership alone; revoked/expired/foreign grants fail closed |

## Preserved journey

`Ask → Understand → Check → Find Care → Act → Track → Follow Up → Continue`

The navigation map does not activate unavailable capabilities or create a parallel identity/session model.
