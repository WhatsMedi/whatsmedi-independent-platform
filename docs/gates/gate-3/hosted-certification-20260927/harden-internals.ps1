$ErrorActionPreference='Stop'
$before=(Get-Content "$PSScriptRoot/before-hardening.json" -Raw | ConvertFrom-Json).verification
$original=(Get-Content "$PSScriptRoot/migration-catalog.json" -Raw | ConvertFrom-Json).verification
foreach($fn in $before.functions){
 $expected=$original.functions|Where-Object {$_.name -eq $fn.name}
 if($fn.body -cne $expected.body -or ($fn.acl|ConvertTo-Json -Compress) -cne ($expected.acl|ConvertTo-Json -Compress)){throw 'Function drift; stop'}
}
foreach($name in @('whatsmedi_health_os_record','whatsmedi_health_os_snapshot')){
 $wrapper=$before.functions|Where-Object {$_.name -eq $name}
 if(-not $wrapper.security_definer -or $wrapper.acl -notcontains 'postgres=X/postgres' -or $wrapper.acl -notcontains 'service_role=X/postgres'){throw 'Canonical wrapper ownership/privilege mismatch'}
}
# postgres-owned SECURITY DEFINER wrappers call the guard with owner privileges.
# The trigger executes as part of the protected table operation, not a public RPC.
. "$PSScriptRoot/existing-credential.ps1"
try {
 $query='begin; revoke execute on function public.whatsmedi_health_os_guard(uuid,uuid,uuid,text,boolean) from service_role; revoke execute on function public.whatsmedi_health_os_immutable_event() from service_role; commit;'
 $null=Invoke-RestMethod -Method Post -Uri 'https://api.supabase.com/v1/projects/tyaittqixrzufrqbppqb/database/query' -Headers $headers -ContentType 'application/json' -Body (@{query=$query;read_only=$false}|ConvertTo-Json -Compress) -TimeoutSec 60
 @{acknowledged=$true;time=(Get-Date).ToString('o');operations=2} | ConvertTo-Json | Set-Content "$PSScriptRoot/hardening-response.json"
 Write-Output 'Two exact revocations acknowledged; independent verification pending.'
} catch {throw 'Hardening result uncertain; no retry. Inspect read-only.'}
finally {$headers.Clear();$token=$null}
