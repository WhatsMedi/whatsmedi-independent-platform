param([string]$destination='docs/gates/gate-4/reconciliation-20261003')
$ErrorActionPreference='Stop'
. 'docs/gates/gate-3/hosted-certification-20260927/existing-credential.ps1'
function Read-Hosted([string]$name,[string]$query) {
 $result=Invoke-RestMethod -Uri 'https://api.supabase.com/v1/projects/tyaittqixrzufrqbppqb/database/query/read-only' -Method Post -Headers $headers -ContentType 'application/json' -Body (@{query=$query}|ConvertTo-Json -Compress) -TimeoutSec 60
 $result | ConvertTo-Json -Depth 100 | Set-Content -LiteralPath "$destination/$name.json"
 Write-Output "Saved read-only evidence: $name"
}
try {
 Read-Hosted 'current-state' @'
select jsonb_build_object(
 'captured_at',now(),'read_only',current_setting('transaction_read_only'),
 'actors',(select jsonb_agg(jsonb_build_object('id',u.id,'banned',u.banned_until>now(),'run_owned',u.raw_user_meta_data->>'gate4_run'='gate4-20260927','role',p.account_role,'sessions',(select count(*) from auth.sessions s where s.user_id=u.id),'refresh_tokens',(select count(*) from auth.refresh_tokens r where r.user_id=u.id::text))) from auth.users u left join public.profiles p on p.user_id=u.id where u.id in ('37924eb6-15d5-446f-8532-2c2338b98f21','5bed9bf2-a503-4820-ba8c-82172b7dda45')),
 'services',(select jsonb_agg(jsonb_build_object('id',id,'active',active)) from public.whatsmedi_services where account_id='872c3961-9ea5-4f28-b9a6-21e52965218f'),
 'providers',(select jsonb_agg(jsonb_build_object('id',id,'active',active)) from public.whatsmedi_providers where account_id='872c3961-9ea5-4f28-b9a6-21e52965218f'),
 'consents',(select jsonb_agg(jsonb_build_object('id',id,'status',status,'purpose',purpose,'granted_at',granted_at,'expires_at',expires_at)) from public.whatsmedi_person_authorizations where account_id='872c3961-9ea5-4f28-b9a6-21e52965218f'),
 'executions',(select jsonb_agg(jsonb_build_object('id',id,'status',status,'row_hash',md5(to_jsonb(t)::text))) from public.whatsmedi_action_executions t where account_id='872c3961-9ea5-4f28-b9a6-21e52965218f'),
 'events',(select jsonb_agg(jsonb_build_object('id',id,'row_hash',md5(to_jsonb(t)::text))) from public.whatsmedi_health_events t where account_id='872c3961-9ea5-4f28-b9a6-21e52965218f'),
 'messages',(select count(*) from public.messages where conversation_id='86c0347c-8010-40e0-b54e-be644b457f46'),
 'config',(select count(*) from public.whatsapp_config where id='ec09cfb0-d1b6-4e48-a33a-4a2bc181dcdc'),
 'migration_count',(select count(*) from supabase_migrations.schema_migrations where version='20260927110000')
) as state;
'@
 Read-Hosted 'inventory' (Get-Content -Raw 'docs/gates/gate-4/hosted-execution/inventory.sql')
 Read-Hosted 'schema' (Get-Content -Raw 'docs/gates/gate-4/hosted-preflight/schema-inspection.sql')
 Read-Hosted 'history' (Get-Content -Raw 'docs/gates/gate-4/hosted-preflight/history.sql')
 Read-Hosted 'fingerprints' (Get-Content -Raw 'docs/gates/gate-4/hosted-execution/fingerprint-after.sql')
} finally {$headers=$null;$token=$null}
