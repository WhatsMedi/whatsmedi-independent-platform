# WhatsMedi provider WhatsApp journey

Implementation checkpoint: 22 October 2026.

## Implemented in source

The existing WACRM flow-template registry exposes `whatsmedi_providerverse`. It uses the existing `/api/flows` template-clone path and conversation runner, account-scoped flow runs, buttons/list replies, saved answers, optimistic updates and Meta message-id duplicate handling. It adds no database, transport, account or parallel CRM.

Entry keywords are exact: `join provider`, `provider setup`, `provider support`. Existing `/provider` authenticated summary/handoff remains unchanged. The template does not intercept seeker greetings.

The 112-node graph covers purpose → setup consent → two category menus → five category-specific business questions → review/edit/cancel → credential requirements → independent-review team handoff. All twelve registry categories have separate service and availability questions. The support menu routes verification status, appointments, availability changes, service requests, follow-ups, pause/resume and privacy to an accountable team. Selecting a topic does not execute a backend action.

These are interactive WhatsApp messages run by WACRM, not a published Meta native WhatsApp Flow form. Answers are business intake, not validated credentials. The existing runner does not validate free-text business inputs; the application reviewer must check them. Never collect credentials or patient records through collect_input or the runner's public media node. Private documents go through the existing authenticated provider credential route and bucket.

## Operational completion boundary

Source completion is not live service activation. This template does not provision organisations, issue authenticated access links, approve credentials, accept bookings, take payments, prescribe, release reports, dispense or dispatch ambulances. Those require the existing governed services and an authorised operator. The onboarding handoff explicitly states that the service is not yet active.

## Existing-system release sequence

1. Pass application CI and the new conversation tests on the exact commit.
2. Reconcile production CLI-uploaded WACRM source with the GitHub baseline before promoting an application build.
3. Database prerequisite migrations are now applied to the confirmed production project; RLS, restricted RPC access and private bucket checks pass. Complete authenticated upload/review acceptance; do not reapply. See LIVE-READINESS-2026-10-22.md.
4. Verify the existing Meta NKHC/business-number configuration and signed inbound routing. The last database audit found no whatsapp_config rows; do not assume the transport works.
5. In the existing WACRM account, clone `whatsmedi_providerverse` using `/api/flows` POST `template_slug`. It is created as a draft. Inspect overlapping entry keywords and the account's existing Flows opt-in, then activate through its existing validated activation API.
6. Run one real consented provider through the complete setup, private credential upload, independent review, authorised activation and a category-specific service rehearsal. Verify a real result and follow-up before declaring that category operational.
7. Repeat real-provider acceptance for each additional category. Support requests remain human-assisted until a tenant-authorised service adapter is implemented and verified.

## Evidence

Local graph check: 112 nodes, 137 edges; twelve category paths reachable; no missing edges; list/button limits checked. Vitest coverage in `src/lib/flows/whatsmedi-provider-template.test.ts` checks registry exposure, activation validation, consent refusal, category reachability, all twelve confirmation/edit/cancel paths, credential expectations and support handoffs. This does not establish live Meta delivery.
