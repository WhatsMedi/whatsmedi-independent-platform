# WhatsMedi historical source recovery

This private branch preserves development history separately from the application. The [inventory](inventory.csv) has one row for each of 6,131 original Git blob IDs. Files in the archives are historical snapshots, not live application changes. Multiple versions of a source path may be present.

| Location or treatment | Versions |
|---|---:|
| Exact copies in this recovery folder | 2,044 |
| Sanitized or re-encoded snapshots in this folder | 733 |
| Existing Git history, equivalent after CRLF normalization | 969 |
| Offline only, no content in this snapshot | 2,385 |

The 2,777 versions in this folder include 2,754 archive objects, 16 governance documents and 7 brand icons. The archives contain code, historical SQL, project notes and other documentation. The manifest inside each archive records source paths and SHA-256 checksums. Modified snapshots can contain placeholders for contact details, local paths and identifiers. Refer to the stored Git ID for the exact version preserved here. Do not run these files or apply historical migrations directly.

## Finding and recovering a file

Use a full Git clone of this recovery branch. In this directory with Python 3.10 or later, run:

- `python recover.py` to verify the five archives and inventory mappings.
- `python recover.py --find assurance.ts` to search indexed paths.
- `python recover.py ORIGINAL_GIT_ID NEW_FILE` to recover one stored version to an unused filename. Use the first column of the CSV. Direct snapshots and historical matches require the Git object database.

The 969 history matches have matching text after line-ending normalization. Exact source bytes may differ. Their original review flags remain in the inventory.

## Offline exclusions

| Reason | Versions |
|---|---:|
| Browser screenshots | 1,255 |
| Generated evidence and reports | 871 |
| Security screening | 129 |
| Data screening | 51 |
| Private configuration | 42 |
| Operational material | 32 |
| Remaining sensitive indicators | 3 |
| Historical graphics | 2 |

These entries have IDs and dispositions only. Screening flags are precautionary and do not establish that a secret or personal record is present. Preserve the encrypted offline originals and their Windows account. This branch is not a complete independent backup. Historical claims do not certify current release behavior.
