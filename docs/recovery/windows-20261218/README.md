# WhatsMedi historical source recovery

This private branch preserves development history separately from the application. The [inventory](inventory.csv) has one row for each of 6,131 original Git blob IDs. Files in the archives are historical snapshots, not live application changes. Multiple versions of a source path may be present.

| Location or treatment | Versions |
|---|---:|
| Exact copies in this recovery folder | 2,044 |
| Sanitized or re-encoded snapshots in this folder | 733 |
| Existing Git history, equivalent after CRLF normalization | 969 |
| Encrypted backup only, no content in this snapshot | 2,385 |

The 2,777 versions in this folder include 2,754 archive objects, 16 governance documents and 7 brand icons. The archives contain code, historical SQL, project notes and other documentation. The manifest inside each archive records source paths and SHA-256 checksums. Modified snapshots can contain placeholders for contact details, local paths and identifiers. Refer to the stored Git ID for the exact version preserved here. Do not run these files or apply historical migrations directly.

## Finding and recovering a file

Use a full Git clone of this recovery branch. In this directory with Python 3.10 or later, run:

- `python recover.py` to verify the five archives and inventory mappings.
- `python recover.py --find assurance.ts` to search indexed paths.
- `python recover.py ORIGINAL_GIT_ID NEW_FILE` to recover one stored version to an unused filename. Use the first column of the CSV. Direct snapshots and historical matches require the Git object database.

The 969 history matches have matching text after line-ending normalization. Exact source bytes may differ. Their original review flags remain in the inventory.

## Excluded from the screened collection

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

The original inventory label “Offline only” refers to this screened collection. All 6,131 originals, including the 2,385 exclusions, are now preserved in the [separate encrypted backup](https://github.com/WhatsMedi/whatsmedi-independent-platform/tree/f6637dc23aae47a163863e62b0413b191aa71fd5). The encrypted index contains the original paths. The key is held separately by the owner. Do not merge the backup branch into a deployment branch or store the key in Git.

A fresh download of all 11 parts passed decryption and integrity checks for 504,652,174 source bytes. The original Windows profile and disks are no longer needed for these versions. This does not include a live database backup. Historical inclusion does not mean the code has been activated in the application.
