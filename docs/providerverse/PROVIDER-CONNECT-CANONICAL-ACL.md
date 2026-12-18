# Smart OPD canonical permission gate

This separate review-only PR workflow replays the existing canonical migration chain on a fresh GitHub-hosted runner, verifies the canonical schema, loads the two reception review candidates into that disposable database, and runs the catalog preflight. The 58 checks fail closed for missing objects or mismatched permissions. Candidate installation failures are also blockers. No hosted database URLs, credentials, deployment steps, migrations or widened grants are introduced.

The existing Gate 5 migration restricts direct execution of the consent helper and grants read-only privileges on supply tables. The invoker candidates are therefore not assumed compatible. This workflow is expected to expose unresolved compatibility issues, not to make them pass. A green ACL-only check would still not establish row-level authorization, concurrent lock safety or release readiness.

Only the isolated Provider Connect PR triggers this new job. The existing canonical migrations and CI workflows are unchanged.
