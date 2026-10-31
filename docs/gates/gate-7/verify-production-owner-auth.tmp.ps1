param([switch]$PreflightOnly)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

function Invoke-Json([string]$Method, [string]$Uri, [hashtable]$Headers, $Body = $null) {
  $params = @{ Method = $Method; Uri = $Uri; Headers = $Headers; TimeoutSec = 25; ErrorAction = 'Stop' }
  if ($null -ne $Body) { $params.ContentType = 'application/json'; $params.Body = ($Body | ConvertTo-Json -Compress -Depth 8) }
  Invoke-RestMethod @params
}
function Fail-Preflight([bool]$ProjectPassed = $false) {
  if ($ProjectPassed) { Write-Output 'PROJECT_MATCH=PASS' } else { Write-Output 'PROJECT_MATCH=FAIL' }
  Write-Output 'OWNER_MATCH=FAIL'
  exit 1
}

$tenantId = 'fa5d1da0-52e2-4395-96ba-3508fee1c04b'
$expectedEmail = 'nkhc.sandeep@gmail.com'
$productionOrigin = 'https://wacrm-production-4ab2.up.railway.app'
$supabaseUrl = $env:NEXT_PUBLIC_SUPABASE_URL
$anonKey = $env:NEXT_PUBLIC_SUPABASE_ANON_KEY
$serviceKey = $env:SUPABASE_SERVICE_ROLE_KEY
if ([string]::IsNullOrWhiteSpace($supabaseUrl) -or [string]::IsNullOrWhiteSpace($anonKey) -or [string]::IsNullOrWhiteSpace($serviceKey)) { Fail-Preflight }
$supabaseUrl = $supabaseUrl.TrimEnd('/')
$publicHeaders = @{ apikey = $anonKey; Authorization = "Bearer $anonKey" }
$adminHeaders = @{ apikey = $serviceKey; Authorization = "Bearer $serviceKey" }

# Verify the production public key against its configured project URL and compare the served login bundle.
try { $null = Invoke-Json 'GET' "$supabaseUrl/auth/v1/settings" $publicHeaders } catch { Fail-Preflight }
try {
  $page = (Invoke-WebRequest -Uri "$productionOrigin/login" -TimeoutSec 25 -UseBasicParsing).Content
  $assets = [regex]::Matches($page, '<script[^>]+src=["'']([^"'']+\.js[^"'']*)["'']') | ForEach-Object { $_.Groups[1].Value }
  $chunks = [System.Collections.Generic.List[string]]::new()
  foreach ($asset in $assets) {
    $assetUrl = if ($asset.StartsWith('http')) { $asset } else { "$productionOrigin$asset" }
    try { $chunks.Add((Invoke-WebRequest -Uri $assetUrl -TimeoutSec 25 -UseBasicParsing).Content) } catch { }
  }
  $bundle = [string]::Join('', $chunks)
  if (!$bundle.Contains($supabaseUrl) -or !$bundle.Contains($anonKey)) { Fail-Preflight }
  $page = $null; $bundle = $null; $chunks.Clear()
} catch { Fail-Preflight }

# Resolve only the requested tenant-owner profile and its exact Supabase Auth record.
try { $profiles = @(Invoke-Json 'GET' "$supabaseUrl/rest/v1/profiles?account_id=eq.$tenantId&account_role=eq.owner&select=user_id,account_id,account_role" $adminHeaders) } catch { Fail-Preflight }
if ($profiles.Count -ne 1 -or $profiles[0].account_id -ne $tenantId -or $profiles[0].account_role -ne 'owner') { Fail-Preflight $true }
$userId = [string]$profiles[0].user_id
$profiles = $null
try { $authUser = Invoke-Json 'GET' "$supabaseUrl/auth/v1/admin/users/$userId" $adminHeaders } catch { Fail-Preflight $true }
$isActive = !$authUser.deleted_at -and (!$authUser.banned_until -or [datetime]$authUser.banned_until -le [datetime]::UtcNow)
$isConfirmed = [bool]$authUser.email_confirmed_at
$hasEmailIdentity = @($authUser.app_metadata.providers) -contains 'email' -or @($authUser.identities | ForEach-Object { $_.provider }) -contains 'email'
$ownerMatches = $authUser.id -eq $userId -and $authUser.email -ceq $expectedEmail -and $isActive -and $isConfirmed -and $hasEmailIdentity
$authUser = $null
if (!$ownerMatches) { Fail-Preflight $true }

Write-Output 'PROJECT_MATCH=PASS'
Write-Output 'OWNER_MATCH=PASS'
if ($PreflightOnly) { Write-Output 'ADMIN_UPDATE_PERSISTED=NOT_READABLE; PASSWORD_AUTH_REQUIRED'; exit 0 }

# Match WACRM: signInWithPassword uses POST /auth/v1/token?grant_type=password with the public project key.
$securePassword = Read-Host 'New password (hidden)' -AsSecureString
$secureConfirm = Read-Host 'Confirm password (hidden)' -AsSecureString
if ($securePassword.Length -lt 16 -or $secureConfirm.Length -lt 16) {
  Write-Output 'PASSWORD_AUTH=FAIL error_code=password_length message=Password must be at least 16 characters'
  exit 1
}
$ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePassword)
$ptrConfirm = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureConfirm)
try {
  $passwordText = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)
  $confirmText = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptrConfirm)
  if (![string]::Equals($passwordText, $confirmText, [StringComparison]::Ordinal)) {
    $passwordText = $null; $confirmText = $null
    Write-Output 'PASSWORD_AUTH=FAIL error_code=input_mismatch message=Password entries did not match'
    exit 1
  }
} finally {
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr)
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptrConfirm)
  $confirmText = $null
}
try {
  $authResult = Invoke-Json 'POST' "$supabaseUrl/auth/v1/token?grant_type=password" $publicHeaders @{ email = $expectedEmail; password = $passwordText }
  if ($authResult.user.id -eq $userId) {
    Write-Output 'PASSWORD_AUTH=PASS'
  } else {
    Write-Output 'PASSWORD_AUTH=FAIL error_code=user_mismatch message=Authenticated account did not match the tenant owner'
  }
  $authResult = $null
} catch {
  $httpStatus = 0
  try { $httpStatus = [int]$_.Exception.Response.StatusCode } catch { }
  $errorCode = 'auth_error'
  $safeMessage = 'Authentication request failed'
  try {
    $stream = $_.Exception.Response.GetResponseStream()
    $reader = [IO.StreamReader]::new($stream)
    $body = $reader.ReadToEnd() | ConvertFrom-Json
    $rawCode = [string]$body.code
    if ($rawCode -eq 'invalid_credentials' -or $rawCode -eq 'invalid_grant') { $errorCode = 'invalid_credentials'; $safeMessage = 'Invalid login credentials' }
    elseif ($rawCode -eq 'email_not_confirmed') { $errorCode = 'email_not_confirmed'; $safeMessage = 'Email not confirmed' }
    elseif ($rawCode -eq 'user_banned') { $errorCode = 'user_unavailable'; $safeMessage = 'Account unavailable' }
    elseif ($httpStatus -eq 429) { $errorCode = 'rate_limited'; $safeMessage = 'Authentication rate limit exceeded' }
    $reader.Dispose(); $body = $null
  } catch {
    if ($httpStatus -eq 429) { $errorCode = 'rate_limited'; $safeMessage = 'Authentication rate limit exceeded' }
  }
  Write-Output "PASSWORD_AUTH=FAIL error_code=$errorCode message=$safeMessage"
}
$passwordText = $null
$securePassword.Dispose()
$secureConfirm.Dispose()
