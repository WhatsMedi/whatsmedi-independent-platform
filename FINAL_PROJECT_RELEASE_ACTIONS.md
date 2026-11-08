# WhatsMedi Release Actions

| Audit classification / capability | Action | Rationale |
|---|---|---|
| PRESENT_AND_CURRENT public website | KEEP | Canonical routes and shared presentation already exist. |
| PRESENT_AND_CURRENT seeker runtime | KEEP | Authenticated binding, persistence, provenance and recall tests pass. |
| PRESENT_AND_CURRENT Health Vault/report pipeline | KEEP | Canonical migrations, parser and lineage are present. |
| PRESENT_AND_CURRENT Hyperlocal/HealthMap | KEEP | Existing serviceability, rematch, outbox and projection evidence passes. |
| PRESENT_AND_CURRENT Gate 5/provider lifecycle | KEEP | Existing canonical transaction and provider modules are the source of truth. |
| PARTIAL RLS/security advisory | DEFER | Requires explicit policy design; no broad RLS change is safe in this closure. |
| Docker/local Supabase runtime | DEFER | Docker Linux engine is unavailable; no database reset or volume cleanup permitted. |
| Mixed dirty/untracked working tree | DEFER | Requires founder-reviewed release-candidate curation; no files are deleted or staged automatically. |
| Historical/duplicate source repositories | KEEP AS SOURCE-ONLY | No WACRM or unrelated repository access/import performed. |
| Production deployment | DEFER | Requires reviewed release candidate and explicit deployment approval. |

## Required release gates

1. Restore Docker Linux engine and verify preserved local Supabase fixtures.
2. Curate and review the release candidate from the current dirty tree.
3. Resolve the pre-pilot RLS advisory with explicit policies.
4. Run clean build and local website/API acceptance.
5. Obtain separate production deployment approval.
