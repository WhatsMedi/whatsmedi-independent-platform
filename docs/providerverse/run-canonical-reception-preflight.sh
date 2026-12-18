#!/usr/bin/env bash
set -euo pipefail
# Review-only. The database must be newly replayed on a disposable hosted runner.
[[ "${GITHUB_ACTIONS:-}" == true && "${RUNNER_ENVIRONMENT:-}" == github-hosted && "${GITHUB_REPOSITORY:-}" == WhatsMedi/whatsmedi-independent-platform ]] || { echo 'Refusing non-disposable environment' >&2; exit 1; }
name=supabase_db_wm-universal-local-20261011
[[ "$(docker inspect --format '{{.Name}}' "$name")" == "/$name" ]] || exit 1
query() { docker exec -i "$name" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d postgres; }
# No canonical grant changes. Candidate DDL only on the fresh runner DB.
query < docs/providerverse/queue-safety-candidate.sql
query < docs/providerverse/owner-queue-canonical-probe.sql
query < docs/providerverse/owner-queue-positive-canonical-probe.sql
echo 'Owner queue negative runtime probe passed; delegated permission gate follows.'
query < docs/providerverse/reception-authority-candidate.sql
query < docs/providerverse/reception-atomic-candidate.sql
query < docs/providerverse/beta-db-preflight.sql | node docs/providerverse/beta-db-preflight-runner.mjs
