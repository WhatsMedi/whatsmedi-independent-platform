# WhatsMedi development extracted from WACRM

Original upstream code is frozen separately in ../wacrm-original. This folder preserves only post-baseline added/modified versions, with source paths and provenance manifests. main/ contains all 14 main delta files, inert .source copies. Other branch deltas are tracked separately; do not assume all differences are founder-owned until provenance review. Active runtime remains unchanged pending dependency-aware refactoring and CI.

## Historical branches

All 38 branch heads audited against the pinned original baseline. Five batch audits list branch-specific missing versions; unique-recovery-queue.json deduplicates them (695 versions missing at comparison; 12 recovered, 179 log holds, one sensitive-path hold, 503 other candidates pending). Logs are not application source. Historical branch source under objects/ is content-addressed and inert. Do not overwrite the active platform or treat every difference as our intellectual property; upstream and vendor provenance must be reviewed.

## Latest checkpoint

72 historical versions recovered of 695; 179 logs, 1 sensitive path and 443 remaining recovery candidates. See [current queue](unique-recovery-queue.json), [canonical source index](canonical-source-index.json) and its eight shards. The source index distinguishes original unchanged paths, modified upstream paths and additional candidates without moving active runtime files. Prior CI passed; new changes require fresh CI.

## Historical recovery closure — 16 December 2026

All 515 eligible unique historical versions from the audited 38 WACRM branch-head snapshots are recovered into inert content-addressed objects and verified against the Git source blob SHA: 502 text/code/configuration versions and 13 screenshot evidence versions (11 public, two visually reviewed private synthetic workspace screenshots with no visible PHI). 179 logs and one sensitive path remain deliberately excluded; their original source references remain recorded. No ordinary recovery candidate is pending. This is branch-head snapshot coverage, not all intermediate Git history or a full functional integration. Original upstream baseline remains 502/503 preserved with one environment example held; 14/14 main modifications are isolated. No active code or vendor repository changed by this recovery. Do not retire any source repository until sensitive holds, runtime parity, history and deployment gates are reconciled. The source register supersedes earlier point-in-time progress counts.
