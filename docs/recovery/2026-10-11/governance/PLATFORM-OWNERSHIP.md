# Universal platform architecture map

Build the universal platform once. Validate each stakeholder independently. Release commercially in stages.

| Pillar | Owns | Existing inspected anchors | Boundary |
|---|---|---|---|
| WACRM | Industry-neutral tenants, WABA, contacts, conversations/inbox, workflows, permissions, communication AI, integrations, analytics/audit | src/app/api/whatsapp/webhook/route.ts; src/lib/auth/account.ts; src/app/api/v1/crm/ | Healthcare state and vertical rules belong in adapters |
| MedCareGPT | Context interpretation, planning, Next recommendations, workforce coordination, explainability and clinical constraints | src/whatsmedi/medcaregpt/gate-1-production-runtime.ts; gate4-runtime.ts; next.ts; src/whatsmedi/agent-runtime/ | No authoritative records or independent regulated execution |
| Health OS | Healthcare identity/consent, Health Orbit longitudinal state, governed Next/actions, provider/CareNetwork, commerce, outcomes/follow-up | src/whatsmedi/identity/; health-context/; health-os/; carenetwork/; action execution SQL | Reuses WACRM infrastructure; owns domain authority |

Universal platform → eight engineering gates → separate stakeholder acceptance → separate sequential commercial release.

Execution: authenticated channel → canonical identity → current purpose consent → authorized Health Context/Orbit → MedCareGPT/Next proposal → workforce → policy/human approval → durable executor → scoped provider adapter → authoritative outcome/follow-up/audit.

Static coexistence is demonstrated in the developer workspace, including webhook imports and governed runtime modules. Exact integrated deployable source, schema and production parity remain UNVERIFIED. Shared CRM healthcare-specific guards require boundary review before refactoring; no source change authorized here.
