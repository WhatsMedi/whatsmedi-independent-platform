# GATE 1 — FUNCTION-FIRST ARCHITECTURE

## Governing Law

Every Gate 1 capability MUST follow:

FUNCTION
? PROCESS
? DATA / CONTRACT
? PERMISSION / SAFETY
? IMPLEMENTATION
? E2E TEST
? OUTCOME
? AUDIT

Technology does not define the architecture.
Business function defines the architecture.

## Canonical Gate 1 Functional Chain

Identity
? Consent
? Health Context
? MedCareGPT
? Agent
? Safety / Policy
? Action
? Provider / Adapter
? Result
? Follow-up
? Audit

## Functional ownership

| Function | Responsibility |
|---|---|
| Identity | Resolve attributable person/actor |
| Consent | Establish permitted use |
| Health Context | Retrieve authorized longitudinal context |
| MedCareGPT | Understand, reason and determine intent/capability |
| Agent | Execute governed agent behavior |
| Safety / Policy | Enforce capability, authorization and safety |
| Action | Execute an approved healthcare action |
| Provider / Adapter | Connect action to actual healthcare supply |
| Result | Capture authoritative execution outcome |
| Follow-up | Continue the operational journey |
| Audit | Record attributable execution evidence |

## Architectural rule

No function may bypass the preceding governance boundary.

No AI component may directly fabricate provider execution.

No successful action may be claimed without an authoritative result.

No write may occur without the applicable authorization/permission contract.

Every important execution path must have an E2E test.
