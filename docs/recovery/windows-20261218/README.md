# WhatsMedi historical recovery

The recovery branch preserves historical versions outside the running application. The inventory lists all 6,131 Git blob IDs. A row alone does not mean the file has been transferred.

| Recovery status | Versions | Location |
|---|---:|---|
| code | 1,183 | code.tar.xz |
| records | 728 | records.tar.xz |
| governance snapshot | 16 | Source commit directories |
| brand icon | 7 | public/brand under this folder |
| canonical LF equivalent | 811 | Equivalent text in existing history after line-ending normalization |
| supplement exact | 20 | supplement.tar.xz |
| supplement with phone redaction | 76 | supplement.tar.xz |
| Other review categories | 3,290 | Retained offline for further review |

The code and records archives contain byte-preserved files under objects/BLOB_ID and a manifest.json mapping them to source paths and SHA-256 digests. Multiple versions at a path are intentional. Historical paths and links may no longer resolve. Approval statements in historical documents do not certify current behavior.

The supplement replaces WhatsApp link numbers with DEMO_NUMBER in 76 snapshots. Use source_ids in its manifest to map original blob IDs to the archived IDs. Use the archived ID when restoring a redacted file.

From this folder, run `python recover.py` to verify all three archives. To recover a single file under a new name, run `python recover.py BLOB_ID OUTPUT_PATH`. Inspect historical code before using it. Never copy a whole archive into the application.

## Archive SHA-256 checksums

- code.tar.xz 8cfe26dc917e7e0c44796976fc35f28e916f052b5750965022bf535cc7a48abd
- records.tar.xz 16e28ff5968869d11fd8dc697d1b2d74c50737051a24a98cd2054a81c4cf9da8
- supplement.tar.xz a31d15013ab5722f0b12771879ead5cd9baa81d50e2df9f7d7cf32d00932b9c7
