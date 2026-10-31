# GATE 1 — FUNCTION MAP

| # | Function | Current repository area | Required E2E proof |
|---|---|---|---|
| 1 | Identity | src/whatsmedi/identity | Identity resolution |
| 2 | Consent | src/whatsmedi/consent | Authorized / denied path |
| 3 | Health Context | src/whatsmedi/health-context | Authorized context retrieval |
| 4 | MedCareGPT | src/whatsmedi/medcaregpt | Intent/routing decision |
| 5 | Agent | src/whatsmedi/agent-runtime | Agent execution |
| 6 | Safety / Policy | Agent capability/policy layer | Allowed / blocked execution |
| 7 | Action | src/whatsmedi/action-engine | Action execution |
| 8 | Provider / Adapter | Provider/healthcare adapters | Real provider operation |
| 9 | Result | Result contract/execution state | Authoritative result |
| 10 | Follow-up | Follow-up operational layer | Continuation |
| 11 | Audit | Agent/action audit layer | Complete audit trail |

## Rule

If a function has no contract, permission boundary, implementation and E2E outcome, it is not considered complete.
