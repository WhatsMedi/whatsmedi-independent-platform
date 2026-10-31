# Gate 5 appointment slice

All supply/provider endpoints require an independently authenticated account member
(existing session or scoped CRM API credential). The database additionally binds
the actor to the canonical provider user. Other account staff cannot act as that provider.

1. `POST /api/provider/supply` with Idempotency-Key and `{operation,input}`.
   Provider operations: participate, capability, offering, slot. Inputs include
   providerId and, where applicable, serviceId. See CONTRACTS.md and SQL signature.
   Verification uses operation verify from a DIFFERENT account owner/admin reviewer,
   with providerId, verified, evidenceReference and expiresAt. No self-verification.
2. `POST /api/marketplace/matches` with personId and requirement containing capability,
   location, deliveryMode, from, to, correlationId. Requires current coordinator
   authorization and current patient booking consent. No clinical eligibility claim.
3. The existing signed WhatsApp webhook accepts `/health supply.appointment` followed
   by JSON containing matchId, providerId, serviceId, scheduledAt, appointmentType,
   confirmed:true and idempotencyKey. Use the exact returned match values. The existing
   persisted inbound message/signature/sender boundary authorizes this confirmation.
   There is no unauthenticated direct execution endpoint.
4. Provider signs in and opens `/provider/appointments`. Assigned requests can be
   accepted/rejected, then completed/cancelled/failed with an evidence reference.
   `GET/POST /api/provider/requests` exposes the same scoped functionality. POST
   requires Idempotency-Key, requestId, version, state and evidence.
5. `GET /api/marketplace/outcome?personId=...&executionId=...` performs fresh authorized
   Patient360/HealthOS reconstruction and Next reevaluation after a provider decision.

Capacity is one unit per request; initial reservations last at most 15 minutes and
never beyond the slot start. Expired reservations no longer allocate capacity and
cannot be accepted. Cancellation/rejection/failure releases allocation; accepted
and completed requests consume the slot. Slot version describes provider schedule
changes; matching is revalidated under the allocation lock.

Minimum scope: exact capability/location/mode, no insurance/clinical eligibility,
no payment collection, no external provider-system adapter, no automatic rebooking.
Provider-entered completion is attributable evidence, not independent certification
that genuine healthcare was delivered. Controlled tests never establish genuine supply.
