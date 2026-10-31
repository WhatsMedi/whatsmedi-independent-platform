param([Parameter(Mandatory=$true)][ValidatePattern('^(same|conflict|rollback)-[ab]$')][string]$Case)
$ErrorActionPreference='Stop'
$manifest=Get-Content "$PSScriptRoot/manifest.json" -Raw|ConvertFrom-Json
$command=Get-Content "$PSScriptRoot/$Case-command.json" -Raw|ConvertFrom-Json
$actor=$manifest.actors[0]
if($manifest.phase -ne 'certifying' -or $command.personId -ne $manifest.entry.personId -or -not $command.ingestKey.StartsWith("g3:$($manifest.runId):")){throw 'Not this synthetic run'}
foreach($id in @($actor.accountId,$actor.userId,$command.personId)){if($id -notmatch '^[a-f0-9-]{36}$'){throw 'Invalid fixture identifier'}}
. "$PSScriptRoot/existing-credential.ps1"
$payload=($command|ConvertTo-Json -Depth 12 -Compress).Replace("'","''")
$record="public.whatsmedi_health_os_record('$($actor.accountId)'::uuid,'$($actor.userId)'::uuid,'$payload'::jsonb)"
# Only request-local claims, no role/credential changes. Same trusted service role
# context as the real PostgREST calls, with independently visible backend PIDs.
$query="with claims as materialized (select set_config('request.jwt.claims','{`"role`":`"service_role`"}',true)), barrier as materialized (select pg_sleep(2) from claims) select pg_backend_pid() as backend_pid, $record as result from barrier"
if($Case.StartsWith('rollback')){$query="with claims as materialized (select set_config('request.jwt.claims','{`"role`":`"service_role`"}',true)), written as materialized (select $record as result from claims) select 1 / (length(result::text)-length(result::text)) from written"}
try {
 $result=Invoke-RestMethod -Method Post -Uri 'https://api.supabase.com/v1/projects/tyaittqixrzufrqbppqb/database/query' -Headers $headers -ContentType 'application/json' -Body (@{query=$query;read_only=$false}|ConvertTo-Json -Compress) -TimeoutSec 30
 if($Case.StartsWith('rollback')){throw 'Expected transaction failure did not occur'}
 $result|ConvertTo-Json -Depth 20|Set-Content "$PSScriptRoot/$Case-result.json"
}catch{
 if($Case.StartsWith('rollback') -and $_.ErrorDetails.Message -match 'division by zero'){
  @{expectedDivisionByZero=$true}|ConvertTo-Json|Set-Content "$PSScriptRoot/$Case-result.json"
 }else{throw 'Synthetic database worker failed; inspect run, never retry automatically'}
}finally{$headers.Clear();$token=$null}
