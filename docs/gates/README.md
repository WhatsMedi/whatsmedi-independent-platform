# WhatsMedi gate evidence

The existing Gate 1–7 implementation and historical evidence are preserved. Pharmacy is a vertical extension; its closure decisions do not rewrite the meaning of older reports.

| Pharmacy Gate         | Current status                                    | Evidence                                                                            |
| --------------------- | ------------------------------------------------- | ----------------------------------------------------------------------------------- |
| 1 — persistent domain | CLOSED locally                                    | [Closure](gate-1/pharmacy/evidence/continuation-20261007/CLOSURE.md)                |
| 2 — transaction       | LOCAL CERTIFIED                                   | API and separate-session browser order/reorder; prescription intake/address/invoice |
| 3 — continuity        | LOCAL CERTIFIED                                   | History, preferences, addresses, family authorisation and refill workflows          |
| 4 — AI assist         | LOCAL CERTIFIED — BOUNDED ASSISTANCE              | Governed manual fallback; live model/OCR/retrieval certification not claimed        |
| 5 — network           | LOCAL CERTIFIED                                   | API/browser onboarding, independent review, activation and QR proof                 |
| 6 — safety/security   | LOCAL CERTIFIED                                   | Persistent RLS, shared CRM scope, MFA, role, consent and private-file proof         |
| 7 — production        | PRODUCTION CERTIFICATION PENDING                  | Local CI and operations configuration; no new deployment                            |
| 8 — pilot             | SOFTWARE READY / REAL-WORLD CERTIFICATION PENDING | Synthetic scenarios and metrics; no real pilot                                      |

Execution policy: **continuous local development**, per the latest end-to-end programme command. Hosted approvals did not stop independent local work. No new Pharmacy schema is installed on hosted production, and no real healthcare identities, messages or production transactions were used. Local certification is distinct from hosted and real-world certification. Existing Gate 1 closure evidence remains historical and intact.

[Continuous programme report](pharmacy-programme/REPORT.md) · [Consolidated approval queue](pharmacy-programme/APPROVAL-QUEUE.md)
