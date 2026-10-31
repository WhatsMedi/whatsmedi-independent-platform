# Owner decision mapping — 2026-10-08

Source: actual `../APPROVAL-QUEUE.md`, read before hosted mutation, and the owner's subsequent production technical certification decision.

| Queue item | A — authorised conditionally | B — not authorised | C — separate owner decision |
| --- | --- | --- | --- |
| 1 Schema/security | Configured production read-only preflight; reviewed five Pharmacy migrations only after every safety condition passes; read-only post-install metadata certification | Destructive SQL, existing-row modification/deletion/reset | Any new staging target; additional remediation outside the accepted migrations; unresolved recovery/backup risk acceptance |
| 2 Identity/configuration/release | Inspect existing production configuration/secrets without exposing values; deploy accepted application to the verified existing environment if complete; labelled synthetic Auth/MFA/technical tests without communication | Real onboarding, real credential handling, real communications, Git publication | New or rotated production secrets; changes to real principals or their factors; provisioning new infrastructure/targets beyond existing configured production |
| 3 Backup/restore | Read existing backup/recovery metadata and inspect current production recovery options | Destructive production restore/reset | New backup configuration or restore-target provisioning; actual database/object restore rehearsal requiring another target |
| 4 Models/communications | Confirm disabled/assistive-only manual fallback and non-sending background-job behaviour | Live clinical AI, OCR-dependent decisions, uncertified clinical retrieval, real outbound transport/messages | New model/data-processor or communication-provider configuration and credentials |
| 5 Real pilot | Labelled synthetic technical Golden Loop only, without real operations or messages | Entire real pharmacy/customer/prescription/medicine/payment/delivery pilot | Any later real-pilot scope requires explicit approval |

Only A may proceed, after its required preflight. Any material finding stops the affected operation. C is not inferred from deployment or synthetic testing permission. No source implementation change, local rebuild, commit, push, merge or destructive operation is authorised by this mapping.
