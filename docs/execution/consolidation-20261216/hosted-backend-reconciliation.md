# Hosted backend reconciliation — 16 December 2026

Read-only inspection at integration commit 97a14ab4426b2e5cfe7ffda0946fcb60efa994c5.

## Supabase
Original WhatsMedi project tyaittqixrzufrqbppqb is INACTIVE. Existing WhatsMedi Preview Synthetic project kcwfjvyjpypysxqznqnc is ACTIVE_HEALTHY (Singapore region). Authorized access recovered via the existing connected account; no credentials changed. Synthetic preview is not a production patient database.

Repository contains 145 root migration SQL files. Hosted history contains 125 records; 16 exact version identifiers match. Historical migrations were recorded with alternate version identifiers (e.g. 001_initial_schema versus 20261031205955 initial_schema). Counts alone do not establish schema parity or missing functionality. Do not replay, repair or reset hosted migration history on this evidence. Next reconcile version/name/content evidence and live schema signatures.

Read-only pg_proc inspection confirms public.wpn_private_disclosure_v1, public.whatsmedi_health_vault_apply and public.whatsmedi_health_vault_snapshot exist. All three have anon EXECUTE=false, authenticated EXECUTE=false, service_role EXECUTE=true. This is a limited privilege check, not full RLS, recipient isolation or E2E certification.

## Vercel
Canonical project whatsmedi-independent-platform (prj_Ckfc9dtFt2kTZdfaNIjCIJXcwxmb). Last five records: four READY previews, one ERROR production. Latest dpl_9qKjh4WD5F4CK61Ckmge5G2ym2eu returned no Git source metadata even with Git info requested. Current integration SHA not demonstrated deployed. Environment metadata shows twelve visible preview variable entries, including NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY. No decryption or secret values inspected. WPN private-draft, credential-fixture and private-origin variables are not among these visible entries. Production environment metadata not certified. Do not infer actual backend destination from key names.

## Release gates
1. Establish reviewed migration mapping and schema equivalence.
2. Verify exact Git source linkage and current CI.
3. Confirm isolated preview target, required environment names and safe values via authorized dashboard configuration; no secret transfer.
4. Deploy reviewed commit to preview only and test synthetic auth, MFA, pharmacy draft and denial flows.
5. Production remains blocked until separate backend, migration, real-data and regulatory acceptance.

No database data read, migration applied, environment modified, deployment triggered, domain switched or vendor repository changed.
