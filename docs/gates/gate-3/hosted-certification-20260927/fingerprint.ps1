param([Parameter(Mandatory=$true)][ValidateSet('before','after')][string]$Phase)
$ErrorActionPreference='Stop'
$schema=Get-Content "$PSScriptRoot/schema-after-hardening.json" -Raw|ConvertFrom-Json
$manifest=Get-Content "$PSScriptRoot/manifest.json" -Raw|ConvertFrom-Json
$accounts=@($manifest.actors.accountId|Where-Object {$_})
foreach($id in $accounts){if($id -notmatch '^[a-f0-9-]{36}$'){throw 'Invalid run identifier'}}
$ids=($accounts|ForEach-Object {"'$_'::uuid"}) -join ','
$parts=foreach($table in $schema.preflight.tables.name){
 if($table -notmatch '^[a-z_]+$'){throw 'Invalid inspected table name'}
 $columns=@($schema.preflight.columns|Where-Object table -eq $table).column
 $where=''
 if($Phase -eq 'after' -and $accounts.Count){
  if($columns -contains 'account_id'){$where=" where account_id is null or account_id not in ($ids)"}
  elseif($table -eq 'accounts'){$where=" where id not in ($ids)"}
  elseif($table -eq 'whatsmedi_persons'){
   $persons=@($manifest.createdPersonIds)
   foreach($id in $persons){if($id -notmatch '^[a-f0-9-]{36}$'){throw 'Invalid run person'}}
   if($persons.Count){$personIds=($persons|ForEach-Object {"'$_'::uuid"}) -join ',';$where=" where id not in ($personIds)"}
  }
 }
 "select '$table' as table_name,count(*) as row_count,md5(coalesce(string_agg(md5(to_jsonb(t)::text),',' order by md5(to_jsonb(t)::text)),'')) as fingerprint from public.$table t$where"
}
($parts -join ' union all ')+ ' order by table_name'|Set-Content "$PSScriptRoot/fingerprint-$Phase.sql"
& "$PSScriptRoot/../hosted-preflight-20260927/read-only-inspect.ps1" -QueryFile "$PSScriptRoot/fingerprint-$Phase.sql" -ResultFile "$PSScriptRoot/fingerprint-$Phase.json"
