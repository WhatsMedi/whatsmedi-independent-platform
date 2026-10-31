$ErrorActionPreference='Stop'
$migrationPath='supabase/migrations/20260927090000_whatsmedi_health_os_transactions.sql'
if((Get-FileHash $migrationPath -Algorithm SHA256).Hash -ne '30737BD753D559B2BA52AB35CA125E67FF34FD360CE37CC1D7C777236B7C2F72'){throw 'Approved migration hash mismatch'}
. "$PSScriptRoot/existing-credential.ps1"
try {
 $project=Invoke-RestMethod -Method Get -Uri 'https://api.supabase.com/v1/projects/tyaittqixrzufrqbppqb' -Headers $headers
 if($project.id -ne 'tyaittqixrzufrqbppqb' -or $project.status -ne 'ACTIVE_HEALTHY'){throw 'Project drift'}
 $query=Get-Content -LiteralPath $migrationPath -Raw
 $result=Invoke-RestMethod -Method Post -Uri 'https://api.supabase.com/v1/projects/tyaittqixrzufrqbppqb/database/query' -Headers $headers -ContentType 'application/json' -Body (@{query=$query;read_only=$false}|ConvertTo-Json -Compress) -TimeoutSec 60
 @{status='acknowledged';verified=$false;timestamp=(Get-Date).ToString('o');migrationHash='30737BD753D559B2BA52AB35CA125E67FF34FD360CE37CC1D7C777236B7C2F72'} | ConvertTo-Json | Set-Content "$PSScriptRoot/migration-response.json"
 Write-Output 'Migration request acknowledged; independent verification required.'
} catch { throw 'Migration not confirmed. STOP writes; inspect read-only. No automatic retry.' }
finally {$headers.Clear();$token=$null}
