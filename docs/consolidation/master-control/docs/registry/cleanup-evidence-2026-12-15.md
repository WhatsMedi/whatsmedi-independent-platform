# Cleanup evidence — 15 December 2026

Scope: all 24 projects created before 16 September, plus the temporary project; GitHub branch census across the eight exposed repositories. All source and live endpoints remain protected.

## Legacy project history

19 historical projects have one successful production-targeted deployment each; five have eight failed deployments and no successful deployment in the returned history.

| Project | State | Deployment IDs |
|---|---|---|
| whatsmedi-v1 | ERROR x3 | dpl_FH3be9CEsS5wFQXDEWA5LEQs7vjo, dpl_GUFk8Rjha6oGcQMRitiFqkGSUCXs, dpl_4ijQChbXsgGpWrJjLHwUHN9f7Dy6 |
| whatsmedi_global_master_v26_india_funding | ERROR | dpl_HDcbRRCF33pKKNWGEmQ643Deaujm |
| whatsmedi_global_master_v25_production_fullstack_vercel | ERROR | dpl_E73w3MHK22U4Z1Q1Xg1yVpww5c4m |
| whatsmedi_global_master_v24_end_to_end_vercel | ERROR | dpl_8HcYmPkss3c5WB4qfQVLrpNtLzqS |
| whatsmedi_global_master_v23_max_whatsapp_bot_vercel | ERROR x2 | dpl_CDCw3gvT6vM3LFcGdmf9ra1H6SFP, dpl_9wAMzfFcXsatJrQmCbCYB8QERzjV |
| whatsmedi-digital-twin | READY | dpl_DNhXUDZiuVMhhWDiPfQSTjNQ8Bax |
| whatsmedi_global_master_v20_fullstack_vercel | READY | dpl_DeDAqr3AgiCcaLBQ6ncQCC6mG3za |
| whatsmedi_vercel_global_master_v19 | READY | dpl_CtZovjNpKwU4FmnYK2GUNH6NEJCE |
| whatsmedi_vercel_global_combined_v18 | READY | dpl_8vVXE3HB8HDGZRP1HBNpY2LCteuU |
| whatsmedi_vercel_v21 | READY | dpl_DcSUhJQ6rkyoGpMKg3gvbtA9uhF7 |
| whatsmedi_vercel_v13_global_usa-1 | READY | dpl_DzkzWZTDXPDP9fZwppV71h39dkGR |
| whatsmedi_vercel_v17 | READY | dpl_C6n2pQ7xfG8i6zruJWmCYQjKA3jY |
| whatsmedi_vercel_v16 | READY | dpl_HrrMHaR6FE4Go1M1VB4ack2bzUr8 |
| whatsmedi_final_master_sitemap_v15 | READY | dpl_CeMCr9EZinNia7jZAZ53rzdhAoLC |
| whatsmedi_vercel_clean_v14 | READY | dpl_C1wtwfnmbRgFwzedq1CM2a7uY6Jz |
| whatsmedi_vercel_clean_v13 | READY | dpl_6zi8HuwuvE3q4AmswZA8FvAGsCU5 |
| whatsmedi_vercel_clean_v12 | READY | dpl_4azePFGjPNwZzBAMhAgMyX5f9cTr |
| whatsmedi_vercel_v15_india_best | READY | dpl_2WoHyizj5bt59LL23rMZtCoyVr9j |
| whatsmedi_vercel_v13_global_usa | READY | dpl_4prx7HexYNWebae8Amk5XRBRPXXZ |
| whatsmedi_vercel_v11_superclean-1 | READY | dpl_83LRwo1o3Pno3QX33ZWdBfiKSga9 |
| whatsmedi_vercel_clean_v10 | READY | dpl_C2KPy44WiZc1qBUJiweriHbX8nJE |
| whatsmedi_vercel_ready_v9 | READY | dpl_DYYPWvyF4LBmLR2a8mYnuDmytQAV |
| whatsmedi_final_website_v8 | READY | dpl_FaapPHeggNXbNSnHAarb4ZpU9CRD |
| whatsmedi_final_website_v5 | READY | dpl_6Wvsk1bKJd2fdr7dGZohZrmH36fA |

Failed builds have complete returned manifests of 1, 10, 10, 71, 72, 59, 39 and 39 files respectively (301 file entries, not unique). Do not delete before recovering and reviewing their code. This is not a source backup.

## Confirmed exact source duplicate

Retain `whatsmedi_vercel_v13_global_usa` (prj_qyFGx2p8wHAt6erTlp2sh8HnBWdU). Candidate for retirement: `whatsmedi_vercel_v13_global_usa-1` (prj_NDgEUuZaUGXrn8sRxuI8z3kyoByZ). Complete manifests identical, including path and UID:

- src/index.html — 9d0dca8c3a2874b541f25e7d20ad2e62fb1df66c
- src/vercel.json — 8ba65223c1700bf790e1af772fb9dccf4ea69af6
- src/whatsmedi-logo.jpeg — 814798a427ff5eb520e01852212d66d2c2f8be59

Both have zero visible environment variables and zero listed connectors; their default Vercel domains differ. Domain consumers, hidden dependencies and restoration must still be verified. No delete performed. Preserve original branding files as historical artifacts, not approved new production assets.

## Empty temporary project

.tmp-solutions-preview-6ca6caa (prj_viVOI0tg5mPrfeNZ9x0Q0eEWA3KH): zero deployments, visible/hidden production env entries, aliases, listed connectors, sessions and named sandboxes; no Git connection, live=false. One reserved default domain tmp-solutions-preview-6ca6caa.vercel.app, no custom domain returned. Lowest-risk deletion candidate; dashboard review and user confirmation required.

## GitHub branch census

| Repository | Branches | Decision |
|---|---:|---|
| WhatsMedi/whatsmedi | 2 | Control repository |
| WhatsMedi/whatsmedi-platform | 5 | Review and recover unique work |
| WhatsMedi/whatsmedi-independent-platform | 18 | Core code candidate |
| WhatsMediHQ/wacrm | 38 | Independent communications boundary |
| WhatsMedi/WhatsMediGPT-7pixs | 0 | Hold for vendor handover |
| WhatsMedi/WhatsMediGPT-API-7pixs | 0 | Hold for vendor handover |
| WhatsMedi/WhatsMediGPT-AI-API-7pixs | 0 | Hold for vendor handover |
| WhatsMedi/WhatsMediGPT-APP-7pixs | 0 | Hold for vendor handover |

63 branches total, pagination exhausted. Branch existence does not establish merge ancestry or functional duplication. Before pruning, verify refs, PR status, unique changes and retention tags. Preserve backup branches, release evidence and safety/security fixes.

## Next gate

Retain master website and active services; recover historical source and compare remaining manifests; map routes and callbacks; verify restore and acceptance before irreversible deletion. No projects, branches, repositories, deployments or production services were deleted in this audit. Direct Vercel deletion requires user action in dashboard.
