# WhatsMedi Independent Platform

This extracted workspace is the independent deployment boundary for
`whatsmedi-independent-platform`.

## Provenance

- Source: the preserved WhatsMedi working tree at extraction time.
- License and attribution files are retained in this workspace.
- Historical WACRM-origin material is retained only for provenance and review;
  it is excluded from Vercel uploads by `.vercelignore`.

## Runtime boundary

- The application uses only the configured development Supabase project for
  this preview.
- No WACRM host, WACRM API key, WACRM SDK, WACRM webhook or WACRM deployment
  URL is configured or contacted by the independent preview.
- WaPilot remains an unconfigured, replaceable future communications adapter.
- Production configuration validation remains strict; preview-only builds do
  not require production service credentials.

## Remaining migration boundary

Some inherited domain adapters and database identifiers retain historical
names from the source application. They are internal source compatibility
identifiers, not network connections. A future schema migration may rename
those identifiers without changing this deployment boundary.
