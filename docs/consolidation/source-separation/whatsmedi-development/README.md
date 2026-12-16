# WhatsMedi development extracted from WACRM

Original upstream code is frozen separately in ../wacrm-original. This folder preserves only post-baseline added/modified versions, with source paths and provenance manifests. main/ contains all 14 main delta files, inert .source copies. Other branch deltas are tracked separately; do not assume all differences are founder-owned until provenance review. Active runtime remains unchanged pending dependency-aware refactoring and CI.

## Historical branches

All 38 branch heads audited against the pinned original baseline. Five batch audits list branch-specific missing versions; unique-recovery-queue.json deduplicates them (695 versions missing at comparison; 12 recovered, 179 log holds, one sensitive-path hold, 503 other candidates pending). Logs are not application source. Historical branch source under objects/ is content-addressed and inert. Do not overwrite the active platform or treat every difference as our intellectual property; upstream and vendor provenance must be reviewed.

## Latest checkpoint

72 historical versions recovered of 695; 179 logs, 1 sensitive path and 443 remaining recovery candidates. See [current queue](unique-recovery-queue.json), [canonical source index](canonical-source-index.json) and its eight shards. The source index distinguishes original unchanged paths, modified upstream paths and additional candidates without moving active runtime files. Prior CI passed; new changes require fresh CI.
