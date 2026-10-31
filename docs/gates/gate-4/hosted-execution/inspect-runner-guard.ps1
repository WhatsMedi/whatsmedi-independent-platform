$ErrorActionPreference='Stop'
. 'docs/gates/gate-3/hosted-certification-20260927/existing-credential.ps1'
try {
 $query="select count(*) as count,max(version) as latest,(select count(*) from pg_catalog.pg_proc where proname like '%whatsmedi_gate4%') as gate4 from supabase_migrations.schema_migrations"
 $check=@(Invoke-RestMethod -Uri 'https://api.supabase.com/v1/projects/tyaittqixrzufrqbppqb/database/query/read-only' -Method Post -Headers $headers -ContentType 'application/json' -Body (@{query=$query}|ConvertTo-Json -Compress))
 @{outerType=$check.GetType().FullName;firstType=$check[0].GetType().FullName;firstCount=$check[0].count;firstLatest=$check[0].latest;firstGate4=$check[0].gate4;response=$check} | ConvertTo-Json -Depth 8 | Set-Content 'docs/gates/gate-4/hosted-execution/runner-guard-diagnostic.json'
} finally { $headers=$null;$token=$null }
