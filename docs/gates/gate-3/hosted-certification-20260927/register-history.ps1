$ErrorActionPreference='Stop'
$v=(Get-Content "$PSScriptRoot/final-hosted-check.json" -Raw|ConvertFrom-Json).verification
$cleanup=Get-Content "$PSScriptRoot/cleanup-verification.json" -Raw|ConvertFrom-Json
$resume=Get-Content "$PSScriptRoot/hosted-resume-result.json" -Raw|ConvertFrom-Json
if($v.history_count -ne 50 -or $v.target_history_count -ne 0 -or $v.helper_execute -or $v.trigger_execute -or -not $v.record_execute -or -not $v.snapshot_execute){throw 'Verified history/privileges required'}
if($resume.status -ne 'PASS' -or $cleanup.unrelatedDifferences.Count -ne 0 -or -not $cleanup.allPlannedDeletionsAbsent -or -not $cleanup.allRetainedKeysPresent){throw 'Certification and cleanup required'}
foreach($actor in $v.actors){if(-not $actor.banned -or -not $actor.run_owned -or $actor.role -ne 'viewer' -or $actor.sessions -ne 0 -or $actor.usable_refresh_tokens -ne 0){throw 'Actor retirement not proved'}}
$migration=Join-Path (Get-Location) 'supabase/migrations/20260927090000_whatsmedi_health_os_transactions.sql'
if((Get-FileHash $migration -Algorithm SHA256).Hash -ne '30737BD753D559B2BA52AB35CA125E67FF34FD360CE37CC1D7C777236B7C2F72'){throw 'Migration source changed'}
$original=[IO.File]::ReadAllText($migration)
$hardening="begin;`nrevoke execute on function public.whatsmedi_health_os_guard(uuid,uuid,uuid,text,boolean) from service_role;`nrevoke execute on function public.whatsmedi_health_os_immutable_event() from service_role;`ncommit;"
# Both array entries describe SQL already executed. They are stored as text,
# never evaluated. Older history remains untouched. No migration replay.
$literalOriginal="'"+$original.Replace("'","''")+"'"
$literalHardening="'"+$hardening.Replace("'","''")+"'"
$query="begin; do `$guard`$ begin if exists(select 1 from supabase_migrations.schema_migrations where version='20260927090000') or (select count(*) from supabase_migrations.schema_migrations)<>50 then raise exception 'History drift'; end if; end `$guard`$; insert into supabase_migrations.schema_migrations(version,name,statements) values ('20260927090000','whatsmedi_health_os_transactions',ARRAY[$literalOriginal,$literalHardening]::text[]); commit;"
$query|Set-Content "$PSScriptRoot/register-history.sql"
. "$PSScriptRoot/existing-credential.ps1"
try{
 $result=Invoke-RestMethod -Method Post -Uri 'https://api.supabase.com/v1/projects/tyaittqixrzufrqbppqb/database/query' -Headers $headers -ContentType 'application/json' -Body (@{query=$query;read_only=$false}|ConvertTo-Json -Compress)
 @{acknowledged=$true;version='20260927090000';migrationReexecuted=$false;storedStatements='original applied migration plus authorized post-apply hardening';checkedAt=[DateTime]::UtcNow.ToString('o')}|ConvertTo-Json|Set-Content "$PSScriptRoot/history-response.json"
 'Only the verified Gate 3 history row registered; no migration SQL executed.'
}catch{throw 'History registration uncertain; inspect read-only before any further mutation'}finally{$headers.Clear();$token=$null}
