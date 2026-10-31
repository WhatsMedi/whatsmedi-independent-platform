# Gate 5 contracts — appointment slice

Status: IN PROGRESS. Controlled fixtures are not genuine supply certification.

CareNetwork reuses providers, organisations, clinics, provider_clinics and services.
Provider participation and independently reviewed professional verification extend
the canonical provider. Capability, delivery mode and location extend the canonical
service. The provider's current user binding plus current account membership grants
ownership; account membership alone never grants provider authority.

Availability belongs to the supply authority: persisted service slot, timezone,
capacity, state and version. Reservation is the provider request's slot allocation.
The slot row is locked before allocation; active reservations are counted under
that lock. Pending reservations expire; accepted/completed requests consume capacity.
Reject/cancel/fail releases capacity. Every mutation is audited.

Marketplace offerings reference services (no duplicate identities). Matches bind
seeker account/person, offering, slot version, supply provenance and expiry. Matching
is not consent to book. Confirmed execution rechecks consent, supply and slot state.
The existing Next/orchestrator/ActionExecutor creates the request through its adapter.

Provider requests reference the existing appointment/execution UUID, match and slot.
They own provider-side state and assignment. requested -> reserved is atomic creation;
reserved -> accepted/rejected/cancelled/failed; accepted -> completed/cancelled/failed.
Completed requires an evidence reference; this is attributable provider evidence,
not automatic independent certification of genuine healthcare fulfilment.

Cross-account access is request-scoped: a provider sees only work addressed to its
canonical provider ID. It receives no general seeker-account or Health OS access.
The seeker account retains the appointment and longitudinal event. Current seeker
booking consent is required at match, execution, read and provider mutation.

Provider events use existing health_events with provider_entered provenance and
execution/request/Next correlation. No Gate 4 historical row is rewritten.
Fresh Patient360/HealthOS reconstruction supplies Next reevaluation. Acceptance is
never completion; rejected/failed state never becomes success.

Hosted schema inspected read-only before migration authoring: preflight/schema.json.
Migration is additive and must be applied once, after review/testing; never replay
protected migrations. Independent provider participation remains a closure prerequisite.
