$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$raw = & railway variable list --project 5d09f04e-3f47-410c-8ae9-e6af020f09db --environment 46ae13d3-c08d-4424-9cff-9be30bdd3a8c --service ddee69d9-3734-4bd4-9cfb-9559d54f50ec --json 2>$null
if ($LASTEXITCODE -ne 0) { Write-Output 'CONFIG_READ=FAILED'; exit 1 }
$config = ($raw -join "`n") | ConvertFrom-Json
$raw = $null
$url = [string]$config.NEXT_PUBLIC_SUPABASE_URL
$key = [string]$config.SUPABASE_SERVICE_ROLE_KEY
$anon = [string]$config.NEXT_PUBLIC_SUPABASE_ANON_KEY
$origin = 'https://wacrm-production-4ab2.up.railway.app'
$format = if (!$key) { 'EMPTY_OR_SEALED' } elseif ($key.StartsWith('sb_secret_')) { 'OPAQUE_SECRET' } elseif ($key.Split('.').Count -eq 3) { 'JWT' } else { 'OTHER' }
$claims = $null
if ($format -eq 'JWT') {
  try {
    $part = $key.Split('.')[1].Replace('-', '+').Replace('_', '/')
    $part = $part.PadRight($part.Length + ((4 - $part.Length % 4) % 4), '=')
    $claims = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($part)) | ConvertFrom-Json
  } catch { }
}
[pscustomobject]@{ supabaseUrl=$url; credentialFormat=$format; jwtRole=$claims.role; jwtProjectRef=$claims.ref; jwtExpiry=$claims.exp; siteUrl=$config.NEXT_PUBLIC_SITE_URL; encryptionKeyNonempty=[bool]$config.ENCRYPTION_KEY; previousKeyNonempty=[bool]$config.ENCRYPTION_KEY_PREVIOUS } | ConvertTo-Json -Compress
function Read-Safe([string]$Stage, [string]$Uri, [hashtable]$Headers) {
  try { return Invoke-RestMethod -Method Get -Uri $Uri -Headers $Headers -TimeoutSec 30 }
  catch {
    $status = $null
    try { $status = [int]$_.Exception.Response.StatusCode } catch { }
    $code = $null
    $message = 'Read request failed; raw exception suppressed'
    try {
      $body = $_.ErrorDetails.Message | ConvertFrom-Json
      if ([string]$body.code -match '^[a-zA-Z0-9_]{1,80}$') { $code = $body.code }
      $candidate = [string]$body.msg
      if (!$candidate) { $candidate = [string]$body.message }
      if ($candidate -match '^[a-zA-Z0-9 .,;:_/-]{1,180}$' -and $candidate -notmatch '(?i)bearer|token|key|password|@|https?') { $message = $candidate }
      elseif ($candidate -match '(?i)invalid.*jwt') { $message = 'Invalid JWT' }
      elseif ($candidate -match '(?i)invalid.*api.*key') { $message = 'Invalid API credential' }
    } catch { }
    [pscustomobject]@{stage=$Stage; httpStatus=$status; code=$code; message=$message; exceptionType=$_.Exception.GetType().FullName} | ConvertTo-Json -Compress | Write-Host
    return $null
  }
}
$headers = @{apikey=$key; Authorization="Bearer $key"}
$public = @{apikey=$anon; Authorization="Bearer $anon"}
$health = Read-Safe 'production_health' "$origin/api/health" @{}
if ($health) { $health | ConvertTo-Json -Compress -Depth 5 }
$settings = Read-Safe 'public_auth_settings' "$url/auth/v1/settings" $public
Write-Output "PUBLIC_AUTH_SETTINGS_SUCCESS=$([bool]$settings)"
try {
  $page = (Invoke-WebRequest -Uri "$origin/login" -UseBasicParsing -TimeoutSec 30).Content
  $assets = [regex]::Matches($page, '<script[^>]+src=["'']([^"'']+\.js[^"'']*)["'']')
  $urlMatch = $false; $anonMatch = $false
  foreach ($asset in $assets) {
    $path = $asset.Groups[1].Value
    if (!$path.StartsWith('/')) { continue }
    $chunk = (Invoke-WebRequest -Uri "$origin$path" -UseBasicParsing -TimeoutSec 30).Content
    if ($url -and $chunk.Contains($url)) { $urlMatch = $true }
    if ($anon -and $chunk.Contains($anon)) { $anonMatch = $true }
    $chunk = $null
  }
  Write-Output "BUNDLE_URL_MATCH=$urlMatch BUNDLE_PUBLIC_CREDENTIAL_MATCH=$anonMatch"
} catch { Write-Output 'BUNDLE_MATCH=UNPROVEN' }
$tenant = 'fa5d1da0-52e2-4395-96ba-3508fee1c04b'
$profiles = Read-Safe 'profiles' "$url/rest/v1/profiles?select=user_id,account_id,account_role&account_id=eq.$tenant" $headers
foreach ($profile in @($profiles)) {
  if (!$profile.user_id) { continue }
  $user = Read-Safe 'admin_user_get' "$url/auth/v1/admin/users/$($profile.user_id)" $headers
  if ($user -and $profile.account_role -eq 'owner') {
    [pscustomobject]@{email=$user.email; authId=$user.id; profileUserId=$profile.user_id; tenantId=$profile.account_id; accountRole=$profile.account_role; confirmed=[bool]($user.email_confirmed_at -or $user.confirmed_at); recoveryTargetMatches=($user.email -ieq 'nkhc.sandeep@gmail.com')} | ConvertTo-Json -Compress
  }
}
$config=$null; $key=$null; $anon=$null; $headers=$null; $public=$null
