# Architecture decision — One WhatsMedi experience, three controlled code and runtime buckets

**Status:** PROPOSED / implementation not certified. Supersedes no signed-off architecture or production configuration.

## User-facing contract

- **Seeker:** Ask WhatsMedi (WhatsApp/web/mobile/QR) → informed navigation → consented secure care journey → verified independent provider → evidence-backed closure.
- **Provider:** Own brand / own WhatsApp number where connected, approved public pharmacy page and QR → authenticated WhatsMedi One workspace → permitted tasks → provider-owned delivery.
- The unified experience does **not** mean a single WhatsApp sender, a single database holding everything, or a single deployable service.

## Boundaries

| Bucket | Authoritative owner | Data / tasks owned | Data / tasks explicitly NOT owned |
| --- | --- | --- | --- |
| A — Messaging and CRM | `WhatsMediHQ/wacrm` | Official WhatsApp API transport adapters, webhooks, consented customer engagement, templates, support queues and interaction delivery receipts | Pharmacist prescribing/dispensing, clinical decisions, order financial truth, the central provider registry |
| B — WhatsMedi OS | Validated code from `WhatsMedi/whatsmedi-independent-platform`, `WhatsMedi/whatsmedi-platform` and reviewed canonical branches | Public sites, approved pharmacy identity, QR resolver, provider matching, healthcare service request state, independent-provider operational receipts, RBAC and consent | Owning medicine stock, dispensing, pharmacy invoices or recording unverified external payment/delivery as final |
| C — MedCareGPT / WHIE | Reviewed governed healthcare intelligence modules; separately deployable only after acceptance | Assistance, safety checks, summarisation and orchestration suggestions with provenance | Autonomous diagnosis, prescribing, pharmacist override, direct release of regulated medicines |

**Source-location decision:** The current canonical registry is `WhatsMedi/whatsmedi` under `whatsmedi@gmail.com`. Code ownership does not change just because a directory is created. Source transfer to this repository is a reviewable future operation.

## WhatsApp ownership and integration

- Official number to preserve as a brand entry: `+91 7060 112 112` (live operational ownership, permissions and routing require independent verification).
- Pharmacy provider-owned numbers may coexist. Do **not** replace a provider's number or silently migrate recipient consent.
- WhatsApp may perform public discovery, onboarding help, notifications and permissible conversations.
- Secure PWA is the regulated medicine workflow surface for prescription upload, identity, pharmacist review, quotation, payment/receipt and claims of order completion; policy/legal review is required.
- Every inbound event must be signature verified, identified (tenant/actor), deduplicated and stored without unnecessary PHI in CRM.
- Required event-envelope proposal: `event_id`, `event_type`, `tenant_id`, `provider_id` where applicable, `occurred_at`, `consent_scope_ref`, `correlation_id`, `payload_schema_version`, `evidence_ref`.
- Integration failures use durable outbox, idempotency keys, bounded retry and ambiguous-send quarantine; WACRM and OS shall have a written schema/version contract before linking.
- WhatsApp/Meta credentials, webhooks, phone-number identifiers, production keys and raw conversations **must never be placed in Git**.

## WhatsMedi One — least privilege

1. Public messaging: no private patient or financial information.
2. Recognised verified provider conversation: strictly permitted operational summaries, no uncontrolled PHI.
3. Authenticated workspace: patient-specific, financial and high-impact actions only under audited per-role authorisation.

No write is allowed until integration tests demonstrate wrong-tenant and wrong-actor denial, audit read-back, event replay correctness and provider-owned data boundaries.

## Service boundaries and deployment

- Preserve existing WACRM deployment independently until its API compatibility and operational capability is tested.
- Public sites and the provider workspace may share the Bucket B codebase while deploying separately.
- Do not create a new MedCareGPT backend based solely on a dashboard demonstration.
- Evidence of a UI or an API route is NOT evidence of completed or certified pharmacy fulfilment.
