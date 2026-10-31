# Gate 6 — Security, Privacy, Clinical Safety, and Audit

## State

Gate 6 is IN PROGRESS. Gate 5 is TECHNICALLY CERTIFIED — REAL-WORLD PILOT
PENDING and remains OPEN. Gate 6 does not close Gate 5 or establish genuine
healthcare supply or fulfilment. Gates 7–8 remain NOT STARTED.

## Scope

Reuse the controls and contracts already implemented across Gates 1–5. Gate 6
is a verification and hardening gate, not permission to replace established
architecture. Changes must preserve tenant isolation, least privilege,
purpose-bound consent, clinical safety boundaries, concurrency guarantees,
immutable audit, and Gate 5 real-pilot acceptance requirements.

## Acceptance criteria

1. **Identity and tenant authorization:** prove authenticated identity, active
   account membership and role checks at service boundaries; prove cross-tenant
   reads and writes are denied, including privileged service-client paths.
2. **Data isolation:** prove database row-level security and narrowly scoped
   privileged functions for health, provider, marketplace, and audit data;
   missing, revoked, expired, future-dated, or wrong-purpose consent must deny
   access or action.
3. **Privacy and minimization:** prove health context is disclosed only to an
   authorized actor for an allowed purpose, and logs/audit evidence do not
   persist unnecessary sensitive payloads or credentials.
4. **Clinical safety:** prove AI/agent outputs cannot autonomously execute
   healthcare actions without required consent, policy, and explicit
   confirmation; unsafe/unsupported actions are refused with truthful feedback.
5. **Audit integrity:** prove allowed, denied, and failed security-sensitive
   actions retain actor, account/person scope, purpose, correlation, outcome,
   and provenance; audit failure cannot produce an unaudited committed action;
   immutable events cannot be rewritten or deleted through application paths.
6. **Operational security evidence:** record current secret/configuration and
   deployment access review, incident/retention ownership, and any residual
   risk. Do not put secret values or unnecessary personal/clinical data in
   evidence artifacts.

## Evidence required for closure

- An acceptance matrix mapping each criterion to executable tests and current
  evidence paths, with negative cases called out explicitly.
- A current focused security/privacy/safety/audit test run with zero unexplained
  failures, plus typecheck and production build after production-code changes.
- Database policy/function evidence and independent read-back for any hosted
  control that cannot be proven locally. No migration may be replayed merely to
  produce evidence.
- A reviewed risk register showing each finding fixed, accepted by the named
  owner, or explicitly blocking closure.
- A sealed Gate 6 verification record. Tests, code presence, or prior-gate
  results alone do not close Gate 6.

## Existing control sources to reuse

- Account authorization and role checks: `src/whatsmedi/operations/`
- Health-context purpose/consent authorization: `src/whatsmedi/health-context/`
- Governed action and immutable audit: `src/whatsmedi/action-engine/` and
  `src/whatsmedi/medcaregpt/`
- Agent capability and audit boundary: `src/whatsmedi/agent-runtime/`
- Gate 5 provider authorization, consent, tenant isolation, and lifecycle:
  `src/whatsmedi/carenetwork/` and
  `src/whatsmedi/carenetwork/testing/`
- Existing closure and hosted evidence: `docs/gates/gate-1/` through
  `docs/gates/gate-5/`

## Explicit non-claims

Gate 6 has not been certified or closed by this contract. Gate 5's real-world
provider pilot, G5.9 genuine healthcare supply, and G5.10 genuine healthcare
fulfilment remain pending until independently attributable real-world evidence
is captured under the existing Gate 5 contract.
