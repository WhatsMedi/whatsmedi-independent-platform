# Owner-only queue verification lane

Canonical gate run 50226911059 replayed the full schema and installed both reception candidates. 48/58 ACL checks passed. Ten missing privileges were found: auth.users SELECT and lock privilege; queue entries SELECT, INSERT, UPDATE and lock privilege; request lock; service profile SELECT and lock; supply slot lock. The consent helper EXECUTE check passed on the actual final schema, so the earlier historical migration concern is not a demonstrated failure in that run.

Decision: preserve the existing protected provider-owner RPC boundary rather than broadening service_role grants. Do not grant direct auth.users reads or queue writes to service_role. Staff delegation is blocked. The canonical runner first installs the existing owner-only safety candidate and executes rollback-only negative runtime probes, then retains the unchanged full delegated permission gate. No success result bypasses its failure.

This is not a production migration, nor an operational owner-only beta. Positive canonical fixtures, actual owner/session authentication, minimal read projection, full consent lifecycle, request day binding, concurrency and delivery verification remain required. The synthetic role settings are test-only and never a way to acquire live actor authority.
