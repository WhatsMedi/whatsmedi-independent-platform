# Controlled migration protocol — GitHub / Vercel / WhatsApp

**Purpose:** move from fragmented historical code to one discoverable engineering source of truth with **zero source loss and zero silent production changes**.

## Wave 0 — census and immutable reference

- [x] Central registry repo established: `WhatsMedi/whatsmedi`.
- [x] Eight currently accessible Git repositories documented, including four empty WhatsMediGPT placeholders and the newly bootstrapped registry repository.
- [x] All 36 Vercel project names and exact IDs recorded.
- [ ] Exact source tree and SHA manifest for each branch/module (Git history remains at original source until reviewed).
- [ ] Vercel source-file fingerprint → Git commit → preview/production deployment mapping.
- [ ] Independent access to any repos under `dr.smhealth@gmail.com` or `whatsmediadmin@gmail.com`.

## Wave 1 — first source slice: Pharmacy public website

Candidate sources:
- `WhatsMediHQ/wacrm`: `integration/final-canonical-v2-20261105` branch, `apps/master-website/src/partner/`, `src/components/pharmacy/`, `src/whatsmedi/pharmacy/`. **Preserve 16 main-only MFA/WhatsApp corrections**.
- `WhatsMedi/whatsmedi-independent-platform`: default `codex/independent-preview` and separate seeker/website PRs.
- Vercel `whatsmedi-home-public-review` and `whatsmedi-launch`: user experience references, not automatic production sources.

For **each migrated file or unit** record in a migration manifest:
```yaml
component: pharmacy-storefront
origin_repo: owner/repo
origin_ref: full-commit-sha
origin_path: path/to/source
origin_blob_sha: verified-Git-blob
destination: modules/01-pharmacy/...
licence_and_dependency_review: pending
security_and_phi_review: pending
owner: assigned-human-reviewer
tests: []
staging_deployment: null
release_gate: BLOCKED
```

Do not copy scripts that embed personal data, tokens, licensing restrictions or external URLs without review. Retain upstream attribution and file changes in Git history where possible.

## Wave 2 — integration, not blind merge

- Bucket A remains independently deployed; integrate via schema-checked signed events.
- Bucket B integrates a single reviewed copy of domain logic. Deduplicate overlapping UI and APIs by behaviour/contract, not filename.
- Bucket C's capability registry and clinical-safety checks become optional adapters only after source, evaluation and policy review.
- Introduce versioned migrations and rollback plans; never replay already-applied migrations blindly.
- Implement isolated staging with synthetic fixtures; signed approved tests for identity switching, emergency, pharmacist authorisation and compensation.

## Wave 3 — release

- Require all eight pre-existing gates to have actual evidence; a local test or historical success does not confer production PASS.
- Promotion requires exact Git SHA, reproducible build, deployment ID, environment, signed responsible reviewer, rollback target and post-deploy smoke.
- No pharmacy production transaction until a real independently licensed provider, pharmacist, patient consent, lawful payment/invoice and verified delivery evidence have been accepted.
- Do not delete historical projects or old repos. Consider archival only after every import is verified and rollback windows expire.

## Required ownership approvals

- Founder: business scope / launch and access policy.
- Technical owner: code provenance, dependency, API, CI and staging.
- Security reviewer: credential, MFA, consent, tenant isolation.
- Pharmacy qualified reviewer: pharmacist-controlled regulated workflow.
- Independent legal/regulatory reviewer: UP FSDA shared-hosted public page interpretation and drug-commerce obligations.

**GitHub repository transfer to `WhatsMediHQ` requires an independently checked admin/transfer workflow; this tool session cannot perform that transfer.**
