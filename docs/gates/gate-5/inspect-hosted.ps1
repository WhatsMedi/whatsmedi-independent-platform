$ErrorActionPreference='Stop'
. 'docs/gates/gate-3/hosted-certification-20260927/existing-credential.ps1'
try {
  $base='https://api.supabase.com/v1/projects/tyaittqixrzufrqbppqb'
  $query="select count(*) as migration_count, max(version) as latest_version, to_regclass('public.whatsmedi_supply_slots')::text as slots_table, current_setting('transaction_read_only') as read_only from supabase_migrations.schema_migrations"
  $body=@{query=$query}|ConvertTo-Json -Compress
  $r=Invoke-RestMethod -Uri "$base/database/query/read-only" -Method Post -Headers $headers -ContentType 'application/json' -Body $body
  $r | ConvertTo-Json | Write-Output
} finally {
  $headers=$null
  $token=$null
}
