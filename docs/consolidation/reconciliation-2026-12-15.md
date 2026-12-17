# Canonical Beta and Website P0 reconciliation — 15 December 2026

Comparison baseline: fb37066ae46ce29a4252a1c5b982b922de047bbd. Source parents: Beta b0b9cb2269d070f7a8b6b165e0eea9f65cd776b1; Website P0 f75d0fa487203c5a1518130a78956f5d0ccc3959.

## Explicit merge resolution (retain reviewed current implementation)

Beta: all 47 changed paths from branch comparison checked. 31 governance/forensic/release files and 8 executable/test/migration files match current Git blob hashes exactly. The remaining 8 differ and the current version is retained; do not overwrite it with the older branch:
- seeker continuity readback, seeker page: retain richer SSRS UI, validated response shape, timeout, retry and authenticated setup.
- continuity service: retain account/person scope, explicit unavailable-source error, current journey state and health document contracts; old optionalRows hides failures. Hosted schema and status parity still require acceptance.
- continuity derivation and tests: retain deterministic priority ordering, source-aware deduplication and additional tests.
- pharmacy bridge authority: retain explicit consent-bound server-side principal resolution; do not restore the legacy auth.uid-dependent resolver.
- hosted adapters and auth bootstrap: retain current preview guard, auth verification and protected transport. Do not restore any-hosted-Supabase guard or reused synthetic identity logic. Do not execute hosted write fixtures in this audit.

Website P0: all 20 changed paths considered. 12 differing binary assets, 7 differing text files, and older proposal to remove icon route. Retain current checksum-pinned brand asset contract, verbatim icon serving route, layout and tests. Retain single-origin server-side registration gate and tests instead of older plural origin setting. No brand visual approval or hosted registration acceptance inferred from hashes. Historical alternatives stay in Git ancestry, not active implementations.

Current source selected as deliberate conflict resolution for both parent branches. This is not a claim that all 67 paths are byte-identical. Add one explicit regression test for rejecting a legacy plural origin configuration and comma-separated origin values. No application runtime, migration, production configuration or data changed by this reconciliation.

## Remaining gates

Combined CI, clinical and tenant-scope acceptance, hosted schema parity, visual branding approval, release/source parity, cross-repository reconciliation, historical Vercel source recovery, rollback and deletion gates remain open. Preserve historical source refs; no deletion authorized merely by merged ancestry.
