$ErrorActionPreference='Stop'
$plan=Get-Content 'docs/gates/gate-5/migration-plan.json' -Raw | ConvertFrom-Json
if($plan.projectRef -ne 'tyaittqixrzufrqbppqb' -or $plan.version -ne '20261003120000'){throw 'Unexpected project/version'}
if((Get-FileHash -LiteralPath $plan.path -Algorithm SHA256).Hash -ne $plan.sha256){throw 'Reviewed migration changed'}
. 'docs/gates/gate-3/hosted-certification-20260927/existing-credential.ps1'
try {
 $base='https://api.supabase.com/v1/projects/tyaittqixrzufrqbppqb'
 $query="select count(*) as count,max(version) as latest,to_regclass('public.whatsmedi_supply_slots')::text as slots from supabase_migrations.schema_migrations"
 $r=Invoke-RestMethod -Uri "$base/database/query/read-only" -Method Post -Headers $headers -ContentType 'application/json' -Body (@{query=$query}|ConvertTo-Json -Compress)
 $check=@($r | ForEach-Object { $_ })
 if($check[0].count -ne 52 -or $check[0].latest -ne '20260927110000' -or $null -ne $check[0].slots){throw 'Hosted schema/history changed; stop and inspect'}
 $migration=Get-Content -LiteralPath $plan.path -Raw
 if($migration.Contains('$gate5migration$')){throw 'Invalid delimiter'}
 $body=$migration -replace '(?im)^begin;\s*','' -replace '(?im)^commit;\s*$',''
 $sql="begin;`n$body`ninsert into supabase_migrations.schema_migrations(version,name,statements) values ('20261003120000','whatsmedi_gate5_supply',array[`$gate5migration`$$migration`$gate5migration`$]);`ncommit;"
 # Never retry an ambiguous mutation. Read history and schema instead.
 $null=Invoke-RestMethod -Uri "$base/database/query" -Method Post -Headers $headers -ContentType 'application/json' -Body (@{query=$sql;read_only=$false}|ConvertTo-Json -Compress) -TimeoutSec 60
 @{version=$plan.version;sha256=$plan.sha256;executedAt=[DateTime]::UtcNow.ToString('o');response='returned';readbackRequired=$true}|ConvertTo-Json|Set-Content 'docs/gates/gate-5/migration-execution.json'
 Write-Output 'Gate 5 additive migration returned; independent readback required.'
} finally {$headers=$null;$token=$null}
