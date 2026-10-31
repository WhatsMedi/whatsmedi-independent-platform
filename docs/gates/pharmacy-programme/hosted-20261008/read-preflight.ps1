$ErrorActionPreference='Stop'
$ProgressPreference='SilentlyContinue'
$target='tyaittqixrzufrqbppqb'
$output=Join-Path $PSScriptRoot 'preflight.json'
$result=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');target=$target;productionMutations=0;secretValuesPrinted=$false}
try {
 . 'docs/gates/gate-3/hosted-certification-20260927/existing-credential.ps1'
 $base='https://api.supabase.com/v1/projects/'+$target
 $project=Invoke-RestMethod -Method Get -Uri $base -Headers $headers -TimeoutSec 30
 if($project.id -ne $target){throw 'Target mismatch'}
 $result.project=[ordered]@{id=$project.id;status=$project.status;region=$project.region;databaseHost=$project.database.host;postgresVersion=$project.database.version}
 if($project.status -ne 'ACTIVE_HEALTHY'){throw 'Target not healthy'}
 $query=Get-Content -LiteralPath (Join-Path $PSScriptRoot 'preflight.sql') -Raw
 $result.catalog=@(Invoke-RestMethod -Method Post -Uri ($base+'/database/query/read-only') -Headers $headers -ContentType 'application/json' -Body (@{query=$query}|ConvertTo-Json -Compress) -TimeoutSec 60)
 $backup=Invoke-RestMethod -Method Get -Uri ($base+'/database/backups') -Headers $headers -TimeoutSec 30
 $result.backup=[ordered]@{pitrEnabled=$backup.pitr_enabled;walgEnabled=$backup.walg_enabled;physicalBackupMetadataPresent=($null -ne $backup.physical_backup_data);backups=@($backup.backups|ForEach-Object{[ordered]@{id=$_.id;status=$_.status;insertedAt=$_.inserted_at;physical=$_.is_physical_backup}})}
 $result.status='READ_ONLY_PREFLIGHT_CAPTURED'
} catch {
 $result.status='READ_ONLY_PREFLIGHT_FAILED'
 $result.errorType=$_.Exception.GetType().Name
 try {$result.httpStatus=[int]$_.Exception.Response.StatusCode} catch {}
} finally {$headers=$null;$token=$null;$credential=$null;$project=$null;$backup=$null}
$result|ConvertTo-Json -Depth 14|Set-Content -LiteralPath $output -Encoding utf8
[ordered]@{status=$result.status;target=$result.target;project=$result.project;metadataRows=@($result.catalog).Count;backupCount=@($result.backup.backups).Count;errorType=$result.errorType;httpStatus=$result.httpStatus;output=$output;productionMutations=0}|ConvertTo-Json -Depth 5
if($result.status -ne 'READ_ONLY_PREFLIGHT_CAPTURED'){exit 1}
