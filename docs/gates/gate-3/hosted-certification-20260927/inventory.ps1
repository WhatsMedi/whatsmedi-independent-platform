$ErrorActionPreference='Stop'
$s=Get-Content "$PSScriptRoot/schema-after-hardening.json" -Raw|ConvertFrom-Json
$m=Get-Content "$PSScriptRoot/manifest.json" -Raw|ConvertFrom-Json
$ids=($m.actors.accountId|ForEach-Object {if($_ -notmatch '^[a-f0-9-]{36}$'){throw 'Invalid run id'};"'$_'::uuid"}) -join ','
$parts=foreach($table in $s.preflight.tables.name){
 $columns=@($s.preflight.columns|Where-Object table -eq $table)
 $where=if($columns.column -contains 'account_id'){"account_id in ($ids)"}elseif($table -eq 'accounts'){"id in ($ids)"}elseif($table -eq 'whatsmedi_persons'){"id in (select person_id from public.whatsmedi_person_accounts where account_id in ($ids))"}else{continue}
 $pk=($s.preflight.constraints|Where-Object {$_.table -eq $table -and $_.definition -like 'PRIMARY KEY*'}).definition
 if(-not $pk){throw "Missing inspected primary key: $table"}
 $pkFields=($pk -replace '^PRIMARY KEY \(|\)$','') -split ', ' 
 $uuidFields=@(($columns|Where-Object type -eq uuid).column)
 $fields=@(($uuidFields + @($pkFields))|Sort-Object -Unique)
 $selection=($fields|ForEach-Object {if($_ -notmatch '^[a-z_]+$'){throw 'Invalid column'};"'$_',t.$_"}) -join ','
 "select '$table' as table_name,coalesce(jsonb_agg(jsonb_build_object($selection)),'[]'::jsonb) as rows from public.$table t where $where"
}
($parts -join ' union all ')+' order by table_name'|Set-Content "$PSScriptRoot/inventory.sql"
& "$PSScriptRoot/../hosted-preflight-20260927/read-only-inspect.ps1" -QueryFile "$PSScriptRoot/inventory.sql" -ResultFile "$PSScriptRoot/inventory.json"
