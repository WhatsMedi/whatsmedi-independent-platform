# Pharmacy release evidence — 2026-10-08

This folder contains copied final local logs, an exact scoped SHA256 source manifest and results summary. Synthetic configuration prevents hosted data access. Earlier failed attempts remain available in the workspace; selected failure logs are retained alongside final results.

| Artifact                                    | Meaning                                                                                  |
| ------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `foundation.log`                            | Pharmacy and shared foundations: 56 files, 311 pass, 0 fail, 0 skip                      |
| `safe.log`                                  | Preserved safe suite: 17 files, 155 pass, 0 fail, 5 existing exclusions                  |
| `prior-gates.log`                           | Prior gates: 4 files, 44 pass, 0 fail, 0 skip                                            |
| `typecheck.log` / `lint.log` / `format.log` | Final checked source quality                                                             |
| `build.log`                                 | Production-mode build with synthetic public/runtime fixtures                             |
| `source-manifest.json`                      | Scoped source/configuration/migration hashes; excludes secrets and unrelated dirty files |
| `results.json`                              | Counts, branch/HEAD, fixture boundaries and certification limits                         |

Suites overlap; counts are not unique-test totals. PGlite/database and local file-adapter proof is not actual hosted Supabase JWT/Storage certification. Review the [programme report](../../REPORT.md), [approval queue](../../APPROVAL-QUEUE.md) and [browser replay](../../../gate-2/pharmacy/evidence/browser-20261008.md).
