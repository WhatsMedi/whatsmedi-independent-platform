$ErrorActionPreference='Stop'
. 'docs/gates/gate-3/hosted-certification-20260927/existing-credential.ps1'
try {
 $query='' + (Get-Content -LiteralPath 'docs/gates/gate-4/hosted-execution/cleanup.sql' -Raw)
 $null=Invoke-RestMethod -Uri 'https://api.supabase.com/v1/projects/tyaittqixrzufrqbppqb/database/query' -Method Post -Headers $headers -ContentType 'application/json' -Body (@{query=$query;read_only=$false}|ConvertTo-Json -Compress) -TimeoutSec 60
 @{returned=$true;executedAt=[DateTime]::UtcNow.ToString('o');verificationRequired=$true} | ConvertTo-Json | Set-Content 'docs/gates/gate-4/hosted-execution/cleanup-response.json'
} finally {$headers=$null;$token=$null}
