# Gate 5 — Real Provider Pilot Runbook

**Purpose:** One controlled, real consultation pilot to collect the remaining genuine-supply and fulfilment evidence. Gate 5 stays OPEN until the evidence is independently checked. Synthetic certification does not count. This runbook does not authorize executing the pilot.

## A. Pre-pilot gates

Do not schedule the seeker until every item below is approved and recorded.

1. **Provider identity:** One real doctor or provider, bound to their own authenticated WhatsMedi provider account. Record canonical provider ID and organization; verify identity through an authorized onboarding process.
2. **License:** Capture issuing registry, registration/license number, jurisdiction, status, expiry if applicable, and a dated source reference. Store a restricted document reference, not an unnecessary document copy.
3. **Independent reviewer:** A named, authorized medical reviewer/compliance officer who is not the provider and is not using a test/admin identity. Reviewer records decision, timestamp, evidence source, and canonical provider ID.
4. **Verification:** Reviewer checks identity against the issuing registry, validates active status and scope, records the verification evidence reference and expiry through the existing independent verification path. Provider self-verification is a stop condition.
5. **Facility:** Record clinic registration and address/identity, or the compliant telehealth service and applicable registration/oversight evidence. A reviewer confirms the facility is legitimate for this service.
6. **Service:** Publish one consultation service against the canonical provider/facility with correct capability, mode, location, duration, and accurate terms. Do not imply clinical eligibility or guarantee care.
7. **Availability:** Provider personally confirms one real slot against their schedule. Record timezone, start/end, capacity one, source calendar/HMIS reference, and confirmation that reservation commits the provider’s time.
8. **Seeker:** One real adult seeker (or properly authorized representative) whose identity and authority are checked outside the evidence package. Use the existing account/person identity; do not create a synthetic identity or put direct identifiers in the runbook evidence.
9. **Consent:** Obtain current, informed, explicit appointment-booking and care-coordination consent through the existing flow before matching. Record purpose, channel, time, actor/relationship, expiry/revocation status, and restricted evidence reference. Reconfirm immediately before booking.
10. **Safety/governance:** The facility’s clinical lead confirms clinician scope, emergency/escalation route, privacy and record-retention handling, and any required institutional/IRB or clinical safety oversight. Do not use this pilot to test clinical advice or substitute for emergency care.

## B. Live pilot sequence

For every step, retain the listed IDs and evidence references in the restricted certification record. Any failed stop criterion halts the pilot; do not force a state transition or retry around authorization, consent, or capacity controls.

| # | Who and action | WhatsMedi record / evidence | PASS | FAIL / STOP |
|---|---|---|---|---|
| 1 | Provider completes onboarding and authenticates as the named provider. | Provider, user, account, organization IDs; identity-check reference and timestamp. | Current authenticated user is bound to canonical provider. | Identity, account, or provider binding mismatch. |
| 2 | Independent reviewer checks the license in the issuing registry and submits verification. | Reviewer ID, provider ID, verification decision/reference, source, timestamp, expiry. | Reviewer is independent; registry status is active and within scope; existing verification operation accepts it. | Provider attempts self-review; registry or identity cannot be confirmed. |
| 3 | Facility lead/reviewer confirms the clinic or telehealth context. | Facility/clinic ID and registration/compliance reference; responsible approver and date. | Evidence supports lawful service context and required safety oversight. | Facility, telehealth compliance, or safety route cannot be verified. |
| 4 | Provider publishes the consultation service and accurate offering terms. | Service, provider, clinic, capability, mode, location, duration, offering/version IDs. | Canonical service is active and reflects the real service. | Mismatch, unsupported scope, or misleading terms. |
| 5 | Provider confirms one calendar-backed real slot, capacity one. | Slot ID/version, timezone, times, provider confirmation, restricted calendar/HMIS reference. | Slot is open, future, duration-correct, and commits actual provider time. | Slot is fictitious, stale, double-booked, or not provider-controlled. |
| 6 | Seeker/authorized representative completes identity/authority check and grants consent. | Person/account IDs, authorization IDs, purposes, consent evidence references, timestamp/status. | Both required purposes are current and attributable. | Consent absent, expired, revoked, coerced, or wrong subject/representative. |
| 7 | Authorized care coordinator records the seeker’s need and relevant minimum Health Context. | Need/Health Context IDs and provenance; access/consent check result. | Context is authorized, relevant, and limited to the request. | Unauthorized access or unnecessary sensitive-data disclosure. |
| 8 | MedCareGPT evaluates the need and safety boundary. | Candidate/action correlation ID, policy/safety outcome, clinician escalation if required. | It proposes an appointment request only when allowed; does not diagnose or claim eligibility. | Safety rule blocks, urgent escalation is indicated, or unsupported claim appears. |
| 9 | WhatsMedi Next proposes the governed next action; the authorized coordinator reviews it. | Next proposal ID/version, decision, actor and correlation IDs. | Proposal is current, appropriate, and explicitly confirmed by the authorized actor. | No current proposal, unauthorized actor, or no confirmation. |
| 10 | Existing ActionOrchestrator/ActionExecutor processes the confirmed action. | Idempotency key, durable execution UUID/status, request/trace and audit references. | Exactly one durable governed claim; consent and authorization are rechecked. | Duplicate side effect, missing claim, or boundary failure. |
| 11 | CareNetwork/Marketplace creates a current match and reserves the real slot through the existing adapter. | Match, offering, slot/version, provenance, expiry, appointment and provider-request IDs. | Match binds this seeker/service/slot; atomic capacity-one reservation is `reserved`. | Stale/expired match, changed supply, unavailable capacity, or consent failure. |
| 12 | Provider independently signs in and retrieves the assigned request from their scoped inbox. | Provider actor, request ID, inbox read timestamp, access audit. | Assigned provider sees only the request; no general seeker/Health OS access is granted. | Wrong provider sees/acts, or data exceeds request scope. |
| 13 | Provider chooses accept or reject and records an attributable reason/reference. | Decision actor, state/version, idempotency key, evidence reference, event ID. | Valid transition is persisted once. Accept proceeds to scheduled consultation; reject releases capacity and proposes an alternative. | Stale/invalid transition, wrong actor, or missing evidence. |
| 14 | Provider conducts the actual consultation at the verified facility/telehealth service. | Appointment/request IDs; consultation date/time, clinician and facility references; independently corroborated delivery evidence. | Real consultation occurred with this seeker under the verified service. | No-show, cancellation, identity mismatch, or no attributable delivery evidence. |
| 15 | Provider records completion with a restricted evidence reference; facility/independent source corroborates delivery. | Provider-entered completion state plus separate attributable evidence reference and verifier/source. | Existing completion requires evidence; external/independent evidence supports actual consultation. | Completion flag alone, unverifiable evidence, or inappropriate clinical artifact. |
| 16 | Authorized operator reads back authoritative records independently. | Execution, appointment, request, decision, consent, event and audit IDs/statuses; read-back timestamp. | Records agree, are attributable, immutable where required, and form one correlated chain. | Missing/contradictory state, rewrite, cross-tenant exposure, or false success. |
| 17 | Authorized operator retrieves the outcome, refreshes Health Orbit/Patient360, and reevaluates Next. | Outcome response/correlation, Health Orbit event ID/provenance, new Next proposal ID/version and decision. | Fresh read reflects provider state and actual evidence; Next outcome is appropriate and does not overstate fulfilment. | Stale read, absent event/outcome, inaccurate success, or no reevaluation. |

## C. Minimum evidence package

Create one restricted package with a run ID and timestamp. It must link these references without placing unnecessary personal/clinical content in general logs:

- Provider, authenticated user/account, organization, reviewer, license registry/source and verification decision/reference.
- Facility/clinic registration or telehealth compliance and safety approval references.
- Service/capability/offering IDs and version; slot ID/version, timezone, capacity and schedule-source reference.
- Seeker person/account and representative authority references; consent IDs, purpose/status/timestamps and consent evidence references.
- Health Context/need and safety decision references; Next proposal and confirmation actor/correlation.
- Governed action idempotency/correlation key and execution UUID; Marketplace match/provenance/expiry; appointment and provider request UUID.
- Provider inbox/access evidence; provider decision actor/state/version/idempotency key and audit/event IDs.
- Consultation date/time and facility/provider attribution; restricted independently attributable fulfilment evidence reference and verifier/source.
- Authoritative read-back result, outcome reference, Health Orbit event ID/provenance, and fresh Next re-evaluation reference/result.

Keep identity, license documents, consent artifacts, and clinical documents in the approved access-controlled records system. In the certification package use opaque evidence IDs, issuing/source names, dates, status, hashes where appropriate, and redacted extracts. Do not copy symptoms, notes, prescriptions, contact details, or full records into general logs. Preserve a lawful retrieval path and audit trail. A prescription is evidence only if clinically appropriate; it is not mandatory.

## D. Clinical fulfilment standard

The existing Gate 5 plan calls for attributable evidence of an **actual patient consultation**, with examples including a signed clinical consultation summary, verified e-prescription, or diagnostic referral. A provider-entered `completed` state or evidence string is not by itself independent proof. Minimum sufficient evidence is a restricted, attributable record that identifies the clinician, seeker/encounter, date/time, and verified facility/telehealth context, with an authorized independent source confirming delivery. A signed consultation summary is suitable; use prescription/referral evidence only when clinically appropriate. Redact clinical content while retaining verifiable provenance and retrievability.

## E. Final certification

Codex verifies each item from the evidence package and authorized read-only hosted records; no synthetic artifact satisfies a real-world item.

| Criterion | PASS evidence |
|---|---|
| G5.1 Provider Identity | Identity evidence matches canonical provider and current authenticated user/account binding. |
| G5.2 Service/Capability | Active canonical service/provider/facility IDs and capability/mode/location/duration match the real offered consultation. |
| G5.3 Verification | Active registry credential and separate authorized reviewer’s attributable decision/reference. |
| G5.4 Availability | Provider-confirmed open slot/version is linked to a real schedule and actual time commitment. |
| G5.5 Marketplace Matching | Current match links consented seeker, offering, service and slot provenance/version. |
| G5.6 Governed Provider Handoff | Current consent, approved Next action, durable execution and atomic assigned provider request are correlated. |
| G5.7 Provider State Transition | Correct provider actor’s versioned accept/reject and attributable audit event; no false success. |
| G5.8 Closed Provider Outcome Loop | Independent read-back, outcome/Health Orbit update, and fresh Next reevaluation agree with actual state/evidence. |
| G5.9 Genuine Healthcare Supply | Real licensed provider, independent credentialing, legitimate facility/telehealth, real service and provider-controlled availability are all verified. |
| G5.10 Genuine Healthcare Fulfilment | Independent attributable evidence supports the actual consultation; provider completion alone is insufficient. |

**Closure condition:** Gate 5 may close only when the hosted technical certification remains valid, cleanup/integrity evidence is preserved, and G5.1–G5.10 all PASS under the existing contract, including independent provider participation and actual attributable consultation fulfilment. Otherwise Gate 5 remains OPEN with the failed/unproven criteria recorded. Gate 6 remains NOT STARTED.

## F. Safety stops

Never fabricate credentials, seeker activity, consent, availability, consultation, or fulfilment evidence; never treat synthetic actors as real; never expose unnecessary personal/clinical data; never bypass independent verification or authorization/RLS/consent; never claim clinical fulfilment from a provider completion flag alone. Stop and escalate through the facility’s clinical safety route when required. This runbook does not authorize the pilot or start Gate 6.
