$ErrorActionPreference='Stop'
if(Test-Path -LiteralPath 'docs/gates/gate-4/hosted-execution/atomicity-result.json'){throw 'Probe already returned; do not repeat'}
. 'docs/gates/gate-3/hosted-certification-20260927/existing-credential.ps1'
try {
 $query='' + (Get-Content -LiteralPath 'docs/gates/gate-4/hosted-execution/atomicity.sql' -Raw)
 $result=Invoke-RestMethod -Uri 'https://api.supabase.com/v1/projects/tyaittqixrzufrqbppqb/database/query' -Method Post -Headers $headers -ContentType 'application/json' -Body (@{query=$query;read_only=$false}|ConvertTo-Json -Compress) -TimeoutSec 60
 $result|ConvertTo-Json -Depth 12|Set-Content 'docs/gates/gate-4/hosted-execution/atomicity-result.json'
}finally{$headers=$null;$token=$null}
