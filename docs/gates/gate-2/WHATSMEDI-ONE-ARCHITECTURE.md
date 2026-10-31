# WhatsMedi One — Gate 2 foundation

WhatsMedi One™ is the unified provider command centre and authenticated provider experience over the existing WhatsMedi platform. The existing `/provider` workspace is its entry. WhatsApp is the primary conversational entry/interface, not the complete provider workspace.

"ZERO FRICTION FOR SAFE INTERACTIONS.
 STRONG AUTHORIZATION FOR SENSITIVE INFORMATION AND ACTIONS."

"EVERY PROVIDER SHOULD ALWAYS BE ABLE TO SEE WHAT WHATSMEDI IS
 DOING FOR THEM AND THE VALUE IT IS CREATING."

ONE PLATFORM. ONE PROVIDER IDENTITY MODEL. ONE DIGITAL CLINIC ARCHITECTURE. MULTIPLE ROLE-AWARE EXPERIENCES.

## Reuse and extension map

Identity: reuse `src/whatsmedi/identity` and its SQL resolver. Membership: `profiles.account_id/account_role`, ownership: `accounts.owner_user_id`. Consent: existing person authorizations. Transactions: existing CRM actions, appointments, follow-ups and outcomes. Messaging: existing WACRM conversations/messages and sender. Timeline/audit: existing health events and AI audit. UI: extend `/provider` and reuse dashboard cards. These contracts are not replaced.

Batch 2 adds durable organisations, clinics, provider associations, activation and a 15-day entitlement; journey state and steps; role assignments constrained by existing account membership; provider context, dashboard composition, evidence-based Value Ledger and authenticated handoff. Provider type is classification, never authority. Account roles remain authoritative; operational roles restrict agent capabilities and cannot bypass account membership.

Dynamic Dashboard Composer means a role/provider/context-aware composition layer over reusable WhatsMedi capabilities. Seven provider types share it. Missing clinical engines, billing, CareNetwork fulfilment and AI briefing are unavailable extension points, not functioning demo buttons.

WhatsMedi Value Ledger™ is an evidence-based measurement and attribution system showing providers measurable value. Operational records created manually are recorded activity, not WhatsMedi-generated acquisition or revenue. Supported platform messaging events establish outbound messages sent, not patient engagement or delivery. Unsupported revenue, time-saving, automated follow-up or referral attribution is rejected. Summary periods are UTC today, seven days, thirty days, trial or validated custom bounds. Financial access requires a separate permission even when no financial metric has evidence.

Public users receive public navigation only. Recognised provider context from a trusted channel may receive permitted aggregate counts; a phone number supplied by a caller confers no authority. Protected workspace access always authenticates a user and rechecks current membership, permission and applicable entitlement. Handoffs are random, stored only as hashes, expire in five minutes, bind actor/account/destination and are consumed once after authentication. Gate 6 owns production security certification.

Gate 3: longitudinal/family health context. Gate 4: operational intelligence and agents. Gate 5: real supply/referrals/fulfilment. Gate 6: hardening/certification. Gate 7: production reliability/scale. Gate 8: controlled pilot. No completion claims for these gates.

Migration rollback: disable the new routes first. New schema is additive; retain records for recovery. Do not drop data or reverse the transaction-table access repair automatically. Gate 1 functions and closure evidence are untouched.

