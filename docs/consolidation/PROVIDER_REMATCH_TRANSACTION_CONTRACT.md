# Provider rematch transaction contract

Status: contract-only; implementation deferred to `PROVIDER-CONTINUITY-007A`.

## Decision

Provider rematch creates a new assignment attempt for the same care request. It never changes the provider on the historical assignment row. Assignment A remains immutable history; Assignment B is a new appointment/action-execution/match/provider-request chain.

The existing `whatsmedi_domain_outbox_commit_rematch` RPC is insufficient because it rematches `whatsmedi_healthcare_intents` only. It does not create a Gate 5 appointment, action execution, marketplace match, or `whatsmedi_provider_requests` row.

## Entity lifecycle

| Entity | Assignment A | Rematch B |
|---|---|---|
| Healthcare intent/journey | same root context | reused; rematch event linked |
| Marketplace match | existing match retained | new match row/version |
| Action execution | existing execution retained | new execution id |
| Appointment | historical appointment retained and closed/failed | new appointment row |
| Provider request | historical request retained with terminal failure state | new request row |
| Eligibility evidence | immutable `eligibility_provenance` | new evidence on B |
| Recovery evidence | event references A | `recovery_provenance` on B |
| Audit/outbox | failure/recovery events retained | replacement-assigned event emitted |

## Lineage contract

The replacement request must carry server-derived lineage in provenance: `rootRequestId`, `previousProviderRequestId`, `rematchSequence`, `recoveryEventId`, `correlationId`, and `journeyId` where available. Callers cannot choose these values.

## State contract

Existing provider-request states remain the storage vocabulary: A transitions from `reserved`/`accepted` to `rejected` or `failed`; B starts as `reserved` and follows the existing provider decision transitions. Recovery-in-progress/completed/no-replacement are represented by recovery event/provenance state until a future canonical state enum is justified.

Supported triggers now: provider `rejected`/`failed` decisions with attributable evidence. Timeout, deactivation, serviceability loss, and fulfilment failure remain future triggers until their persisted source events are authoritative.

## Authority and consent

Only the service-bound recovery transaction may initiate rematch. It must re-read and lock A, verify account/provider ownership, verify the existing subject consent, and reject stale or already-recovered requests. The replacement candidate must pass the same `evaluateProviderEligibility` boundary as an initial assignment. Seeker consent is reused only where the existing authorization explicitly covers recovery; otherwise the result is `CONSENT_REQUIRED`.

## Atomic boundary

One database transaction should lock A, persist the recovery event, create match B, create execution/appointment/request B, write B eligibility and recovery provenance, and emit the rematch audit/outbox event. If an external worker is required, the transaction must first persist a recovery lease/idempotency record and make retries safe.

## Idempotency and concurrency

Canonical key: `(account_id, root_request_id, recovery_event_id)` plus a server-generated rematch command key. Lock the original request and reject any non-current version. A completed rematch returns the existing B request; concurrent workers cannot create a second B.

## No replacement

If no candidate passes eligibility, persist recovery as `RECOVERY_NEEDED`/equivalent with no B assignment. Never report success or create a partial provider request.

## Database gap matrix

| Requirement | Current evidence | Gap |
|---|---|---|
| A assignment/history | `whatsmedi_provider_requests` | present |
| A eligibility | `eligibility_provenance` | present after 006J wiring |
| Recovery event | `whatsmedi_health_events` + `recovery_provenance` | present for provider failure |
| B match | `whatsmedi_marketplace_matches` | new row required |
| B execution | `whatsmedi_action_executions` | new execution required |
| B appointment | `whatsmedi_appointments` | new row required |
| B provider request | `whatsmedi_provider_requests` | new row plus lineage required |
| B recovery provenance | JSONB column exists | write/read transaction required |
| Current assignment readback | provider inbox | must distinguish current vs historical |
| Rematch idempotency | operational command pattern exists | dedicated rematch command required |
| Recovery outbox | domain outbox exists for intents | provider-request linkage required |

## Proposed RPC contract

`whatsmedi_provider_rematch(p_account uuid, p_actor uuid, p_request uuid, p_expected_version integer, p_recovery_event uuid, p_provider_id uuid, p_service_id uuid, p_match_input jsonb, p_command_key text)`

The RPC resolves A, subject/person, candidate authority, and all lineage server-side. `p_provider_id` is only a candidate; eligibility, provider ownership, service/capability, availability, serviceability, consent, and stale state are revalidated inside the transaction. The result returns the existing/new B request identity, rematch sequence, provenance, and current provider state.

## Error contract

`REMATCH_NOT_ALLOWED`, `NO_ELIGIBLE_REPLACEMENT`, `STALE_ASSIGNMENT`, `RECOVERY_ALREADY_IN_PROGRESS`, `RECOVERY_ALREADY_COMPLETED`, `CONSENT_REQUIRED`, and idempotent replay are deterministic outcomes. Foreign account/provider attempts fail with the existing authorization errors.

## Audit and projections

Audit sequence: Assignment A → provider failure → recovery started → replacement evaluated → Assignment B. Provider A receives historical/closed work only; Provider B receives the current actionable item. Seeker continuity keeps the same care journey and exposes provider-change/recovery provenance. WaPilot receives task/event projections; Health OS records meaningful recovery events but does not own assignment truth; Value Ledger counts failure/rematch separately from successful fulfilment.

## Test plan

1. Provider decline creates one recovery event and one B assignment.
2. Replay returns the same B request.
3. Concurrent rematch has one winner.
4. No eligible replacement creates no B assignment.
5. Foreign account/provider and forged provenance are denied.
6. Revoked/expired consent and stale A are denied.
7. A remains unchanged; B is readable and actionable.
8. Provider inbox switches actionability from A to B.
9. Seeker continuity and audit/outbox read back the complete chain.

Implementation remains blocked until this contract receives an implementation mission.
