$ErrorActionPreference = 'Stop'

function Get-Field($o,$n) {
    if ($null -eq $o) { return $null }
    $p = $o.PSObject.Properties[$n]
    if ($null -eq $p) { return $null }
    return $p.Value
}

    $raw = @(& railway @Args)
    if ($LASTEXITCODE -ne 0) { throw "railway_command_failed" }
    $text = ($raw | ForEach-Object { [string]$_ }) -join "`n"
    $start = $text.IndexOf("{")
    if ($start -lt 0) { throw "railway_json_not_found" }
    return ($text.Substring($start) | ConvertFrom-Json)
Write-Host "=== ACCOUNT PROVENANCE READ-ONLY ==="

$config = Read-RailwayJson @(
    'variable','list',
    '--service','wacrm',
    '--environment','production',
    '--json'
)

$url = [string](Get-Field $config 'NEXT_PUBLIC_SUPABASE_URL')
$key = [string](Get-Field $config 'SUPABASE_SERVICE_ROLE_KEY')

if ([string]::IsNullOrWhiteSpace($url) -or
    [string]::IsNullOrWhiteSpace($key)) {
    throw "production_credentials_unavailable"
}

$headers = @{
    apikey        = $key
    Authorization = "Bearer $key"
}

$profiles = @(
    Invoke-RestMethod `
        -Method Get `
        -Uri "$url/rest/v1/profiles?select=user_id,account_id,account_role&account_role=eq.owner" `
        -Headers $headers `
        -TimeoutSec 30
)

Write-Host "OWNER_PROFILE_COUNT=$($profiles.Count)"

if ($profiles.Count -ne 2) {
    Write-Host "EXPECTED_TWO_OWNER_PROFILES=NO"
    Write-Host "PRODUCTION_WRITES=0"
    exit 1
}

for ($i=0; $i -lt 2; $i++) {

    $label = if ($i -eq 0) { "A" } else { "B" }
    $accountId = [string]$profiles[$i].account_id
    $userId    = [string]$profiles[$i].user_id

    $encodedAccount = [uri]::EscapeDataString($accountId)

    $account = @(
        Invoke-RestMethod `
            -Method Get `
            -Uri "$url/rest/v1/accounts?select=id,name,owner_user_id,created_at&id=eq.$encodedAccount" `
            -Headers $headers `
            -TimeoutSec 30
    )

    $org = @(
        Invoke-RestMethod `
            -Method Get `
            -Uri "$url/rest/v1/whatsmedi_organisations?select=id,name,account_id&account_id=eq.$encodedAccount" `
            -Headers $headers `
            -TimeoutSec 30
    )

    $members = @(
        Invoke-RestMethod `
            -Method Get `
            -Uri "$url/rest/v1/profiles?select=user_id,account_role&account_id=eq.$encodedAccount" `
            -Headers $headers `
            -TimeoutSec 30
    )

    $ownerMatchesProfile = $false

    if ($account.Count -eq 1) {
        $ownerMatchesProfile =
            ([string]$account[0].owner_user_id -eq $userId)
    }

    Write-Host ""
    Write-Host "ACCOUNT_${label}_EXISTS=$($account.Count -eq 1)"
    Write-Host "ACCOUNT_${label}_OWNER_MATCHES_PROFILE=$ownerMatchesProfile"
    Write-Host "ACCOUNT_${label}_MEMBER_COUNT=$($members.Count)"
    Write-Host "ACCOUNT_${label}_ORGANISATION_COUNT=$($org.Count)"

    if ($account.Count -eq 1) {
        Write-Host "ACCOUNT_${label}_NAME_PRESENT=$(-not [string]::IsNullOrWhiteSpace([string]$account[0].name))"
        Write-Host "ACCOUNT_${label}_CREATED_AT=$($account[0].created_at)"
    }

    if ($org.Count -gt 0) {
        Write-Host "ACCOUNT_${label}_ORG_NAME_PRESENT=$(-not [string]::IsNullOrWhiteSpace([string]$org[0].name))"
    }
}

Write-Host ""
Write-Host "PROVENANCE_DIAGNOSTIC_COMPLETE=YES"
Write-Host "PRODUCTION_WRITES=0"
