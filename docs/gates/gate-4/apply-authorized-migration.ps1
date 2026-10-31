param([switch]$HostedExecutionApproved)
$ErrorActionPreference='Stop'
if(-not $HostedExecutionApproved){throw 'Explicit Gate 4 hosted execution approval is required. No operation attempted.'}
$plan=Get-Content -LiteralPath 'docs/gates/gate-4/hosted-preflight/migration-plan.json' -Raw | ConvertFrom-Json
if($plan.projectRef -ne 'tyaittqixrzufrqbppqb' -or $plan.version -ne '20260927110000'){throw 'Unexpected target or version'}
if((Get-FileHash -LiteralPath $plan.migrationPath -Algorithm SHA256).Hash -ne $plan.migrationSha256){throw 'Reviewed migration hash changed'}
. 'docs/gates/gate-3/hosted-certification-20260927/existing-credential.ps1'
try {
 $base='https://api.supabase.com/v1/projects/tyaittqixrzufrqbppqb'
 $project=Invoke-RestMethod -Uri $base -Headers $headers -Method Get
 if($project.id -ne $plan.projectRef -or $project.status -ne 'ACTIVE_HEALTHY'){throw 'Project identity/health mismatch'}
 $query="select count(*) as count,max(version) as latest,(select count(*) from pg_catalog.pg_proc where proname like '%whatsmedi_gate4%') as gate4 from supabase_migrations.schema_migrations"
 $response=Invoke-RestMethod -Uri "$base/database/query/read-only" -Method Post -Headers $headers -ContentType 'application/json' -Body (@{query=$query}|ConvertTo-Json -Compress)
 $check=@($response | ForEach-Object { $_ })
 if($check[0].count -ne 51 -or $check[0].latest -ne '20260927090000' -or $check[0].gate4 -ne 0){throw 'Hosted predecessor or Gate 4 state changed; re-inspection required'}
 $migration=Get-Content -LiteralPath $plan.migrationPath -Raw
 if($migration.Contains('$gate4migration$')){throw 'Unexpected SQL delimiter'}
 # One atomic transaction: new DDL and its own history row. No predecessor replay.
 $body=$migration -replace '(?im)^begin;\s*','' -replace '(?im)^commit;\s*$',''
 $sql="begin;`n$body`ninsert into supabase_migrations.schema_migrations(version,name,statements) values ('20260927110000','whatsmedi_gate4_operational_execution',array[`$gate4migration`$$migration`$gate4migration`$]);`ncommit;"
 # Never retry this POST after timeout/ambiguous outcome. Inspect history/schema first.
 $null=Invoke-RestMethod -Uri "$base/database/query" -Method Post -Headers $headers -ContentType 'application/json' -Body (@{query=$sql;read_only=$false}|ConvertTo-Json -Compress) -TimeoutSec 60
 @{executedAt=[DateTime]::UtcNow.ToString('o');project=$plan.projectRef;version=$plan.version;migrationSha256=$plan.migrationSha256;response='returned';readBackRequired=$true} | ConvertTo-Json | Set-Content 'docs/gates/gate-4/migration-execution.json'
 Write-Output 'Gate 4 migration request returned. Independent schema/history/ACL verification is required before certification.'
} finally { $headers=$null; $token=$null }
