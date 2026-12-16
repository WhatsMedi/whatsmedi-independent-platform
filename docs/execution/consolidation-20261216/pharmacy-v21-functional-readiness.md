# Pharmacy V2.1 functional readiness reconciliation — 2026-12-16

Scope: integration branch source inspection, not certification of the separate V2.1 release. Existing routes and code are reused. No production activation or real pharmacy data.

| Core module | Existing source evidence | Remaining gate |
|---|---|---|
| Registration | join-pharmacy EarlyAccessForm; registry draft; provider activation | Real onboarding, identity and independent acceptance |
| Licence | private-credentials route; credential readback | Approved real upload/review and expiry lifecycle |
| Pharmacist | same credential route and pharmacist_registration readback | Registration verification and authorized public photo |
| Website | website-preview and publication-policy | Hosted publication, exact reviewed snapshot, consent and regulatory approval |
| Stock | stock-import, private-disclosures RPC, saved-disclosure-view | Real versioned stock updates; hospital price disclosure and production acceptance |
| QR | counter-poster synthetic draft | Published destination validation and print issuance |
| Admin | authenticated private-workspace status readback | Independent reviewer/admin operations and hosted audit |
| Reports | private-workspace summary; revenue model | Authorized operational reporting/export, verified metrics |

All three private routes now share an explicit preview-project configuration predicate with strict HTTPS origin validation. Disclosure-only access retains its original flag requirements; credential and combined workspace routes still require the separate credential fixture flag. Tests assert fail-closed behavior before private reads. No auth, MFA, publication, credential, payment or regulatory release gate weakened. Fresh CI required. Separate V2.1 deployed-source provenance and hosted E2E remain unverified. Seven Picks excluded.
