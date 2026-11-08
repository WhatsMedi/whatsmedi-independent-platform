# Provider loader recovery matrix

| Capability | Historical/current evidence | Canonical equivalent | Recovery action |
|---|---|---|---|
| Diagnostics | provider type and seeker-side diagnostic references; no provider queue/RPC | none | PARTIAL — keep unavailable status |
| Doctor/Clinic | `whatsmedi_provider_inbox`, appointments, clinics, provider decisions | `providerInbox` / `whatsmedi_provider_experience` | REUSE existing appointment source |
| Follow-up | `whatsmedi_follow_ups`, journeys, Health OS follow-up projection | Health OS and seeker-return repositories | PARTIAL — no provider-scoped loader contract |
| Clarification | Gate 5 clarification/reply interactions and provider actions | `seeker-return-supabase` plus provider action contracts | PARTIAL — no standalone provider inbox loader |
| Fulfilment | Pharmacy transaction action migrations and completion states | vertical transaction services | PARTIAL — preserve vertical truth |

No historical asset supplied a stronger provider-scoped persisted loader than the current canonical contracts. No parallel inbox or CRM was revived.

## Eligibility persistence boundary

The canonical assignment write boundary is the `whatsmedi_provider_requests` transaction/RPC family in `20261003120000_whatsmedi_gate5_supply.sql` and its later account-safe/provider-action migrations. Durable rematch processing is the Health OS/domain-outbox path (`whatsmedi_domain_outbox` plus `whatsmedi_domain_outbox_commit_rematch`). Eligibility evidence is currently constructible in application memory but is not yet a dedicated persisted assignment/rematch field, so no database migration was invented without a verified contract.
