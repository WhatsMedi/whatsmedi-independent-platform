#requires -Version 7.0
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
Set-StrictMode -Version 3.0

$projectId = '5d09f04e-3f47-410c-8ae9-e6af020f09db'
$environmentId = '46ae13d3-c08d-4424-9cff-9be30bdd3a8c'
$serviceId = 'ddee69d9-3734-4bd4-9cfb-9559d54f50ec'
$expectedUrl = 'https://tyaittqixrzufrqbppqb.supabase.co'
$expectedEmail = 'nkhc.sandeep@gmail.com'
$tenantId = 'fa5d1da0-52e2-4395-96ba-3508fee1c04b'
$expectedOwnerId = '78ee486d-2f5b-4bff-8bd5-80c59ead83a2'
$attempted = $false
$putSucceeded = $false
$putStatus = $null
$responseBody = $null
$failureCode = 'UNAVAILABLE'
$failureMessage = 'Operation failed; raw exception suppressed'
$password = $null
$confirmation = $null
$payload = $null
$passwordSecure = $null
$confirmationSecure = $null
$passwordPtr = [IntPtr]::Zero
$confirmationPtr = [IntPtr]::Zero
$client = $null
$handler = $null
$config = $null
$serviceKey = $null
$exitCode = 1

function Get-Field($Object, [string]$Name) {
  if ($null -eq $Object) { return $null }
  $property = $Object.PSObject.Properties[$Name]
  if ($property) { return $property.Value }
  return $null
}

function Read-RailwayJson([string[]]$Arguments) {
  $process = [Diagnostics.Process]::new()
  try {
    $process.StartInfo.FileName = (Get-Command railway -CommandType Application -ErrorAction Stop).Source
    $process.StartInfo.UseShellExecute = $false
    $process.StartInfo.CreateNoWindow = $true
    $process.StartInfo.RedirectStandardOutput = $true
    $process.StartInfo.RedirectStandardError = $true
    foreach ($argument in $Arguments) { $process.StartInfo.ArgumentList.Add($argument) }
    if (!$process.Start()) { throw 'railway_read_failed' }
    $outputTask = $process.StandardOutput.ReadToEndAsync()
    $errorTask = $process.StandardError.ReadToEndAsync()
    if (!$process.WaitForExit(60000)) { $process.Kill(); throw 'railway_read_timeout' }
    $outputText = $outputTask.GetAwaiter().GetResult()
    $null = $errorTask.GetAwaiter().GetResult()
    if ($process.ExitCode -ne 0) { throw 'railway_read_failed' }
    return ($outputText | ConvertFrom-Json -ErrorAction Stop)
  } finally {
    $outputText = $null
    $process.Dispose()
  }
}

function Read-AdminJson([string]$Path) {
  $response = $client.GetAsync("$expectedUrl$Path").GetAwaiter().GetResult()
  try {
    if ([int]$response.StatusCode -ne 200) { throw 'admin_read_non_200' }
    $text = $response.Content.ReadAsStringAsync().GetAwaiter().GetResult()
    return ($text | ConvertFrom-Json -ErrorAction Stop)
  } finally { $text = $null; $response.Dispose() }
}

function Test-Owner($User, [string]$UserId) {
  return ((Get-Field $User 'id') -ceq $UserId -and
    (Get-Field $User 'email') -ieq $expectedEmail -and
    [bool](Get-Field $User 'email_confirmed_at') -and
    !(Get-Field $User 'deleted_at'))
}

function Get-SafeHttpError([string]$Body, [int]$Status) {
  $code = 'UNAVAILABLE'
  $message = 'Supabase rejected the request; unrecognized error details suppressed'
  try {
    $errorObject = $Body | ConvertFrom-Json -ErrorAction Stop
    $candidateCode = [string](Get-Field $errorObject 'code')
    if (!$candidateCode) { $candidateCode = [string](Get-Field $errorObject 'error_code') }
    $knownCodes = @('unexpected_failure', 'validation_failed', 'bad_json', 'bad_jwt',
      'not_admin', 'no_authorization', 'user_not_found', 'weak_password', 'same_password',
      'over_request_rate_limit', 'request_timeout', 'conflict', 'email_not_confirmed',
      'user_banned', 'reauthentication_needed', 'reauthentication_not_valid')
    if ($knownCodes -ccontains $candidateCode) { $code = $candidateCode }
    $messages = @{
      unexpected_failure = 'Auth server reported an unexpected failure'
      validation_failed = 'Auth request validation failed'
      bad_json = 'Auth server rejected JSON format'
      bad_jwt = 'Auth server rejected the admin credential'
      not_admin = 'Admin authorization denied'
      no_authorization = 'Admin authorization missing or rejected'
      user_not_found = 'Target user not found'
      weak_password = 'Password rejected by strength policy'
      same_password = 'New password must differ from the existing password'
      over_request_rate_limit = 'Auth request rate limit exceeded'
      request_timeout = 'Auth server reported request timeout'
      conflict = 'Auth update conflicted with another operation'
      email_not_confirmed = 'Target account is not confirmed'
      user_banned = 'Target account is unavailable'
      reauthentication_needed = 'Auth server requires reauthentication'
      reauthentication_not_valid = 'Auth server rejected reauthentication'
    }
    if ($messages.ContainsKey($code)) { $message = $messages[$code] }
  } catch { }
  if ($code -eq 'UNAVAILABLE') {
    if ($Status -eq 401) { $message = 'HTTP 401; admin authentication rejected' }
    elseif ($Status -eq 403) { $message = 'HTTP 403; admin access forbidden' }
    elseif ($Status -eq 429) { $message = 'HTTP 429; request rate limit exceeded' }
    elseif ($Status -ge 500) { $message = 'Auth service returned a server error' }
  }
  return @{ Code = $code; Message = $message }
}

try {
  $failureMessage = 'Railway target validation failed; no password requested'
  $status = Read-RailwayJson @('status', '--json')
  if ((Get-Field $status 'id') -cne $projectId -or (Get-Field $status 'name') -cne 'nurturing-vibrancy') { throw 'project_mismatch' }
  $environments = @($status.environments.edges | ForEach-Object { $_.node } | Where-Object { $_.id -ceq $environmentId -and $_.name -ceq 'production' })
  if ($environments.Count -ne 1) { throw 'environment_mismatch' }
  $services = @($environments[0].serviceInstances.edges | ForEach-Object { $_.node } | Where-Object { $_.serviceId -ceq $serviceId -and $_.serviceName -ceq 'wacrm' })
    $deploymentList = railway deployment list --service wacrm --environment production --json | ConvertFrom-Json
    if ($null -eq $deploymentList -or $deploymentList.Count -lt 1 -or $deploymentList[0].status -cne 'SUCCESS') { throw 'deployment_not_ready' }
  $failureMessage = 'Production Supabase configuration validation failed; no password requested'
  $config = Read-RailwayJson @('variable', 'list', '--project', $projectId, '--environment', $environmentId, '--service', $serviceId, '--json')
  if ([string](Get-Field $config 'NEXT_PUBLIC_SUPABASE_URL') -cne $expectedUrl) { throw 'supabase_project_mismatch' }
  $serviceKey = [string](Get-Field $config 'SUPABASE_SERVICE_ROLE_KEY')
  if ([string]::IsNullOrWhiteSpace($serviceKey)) { throw 'service_credential_unavailable' }
  # This controlled attempt supports the production legacy JWT format already audited.
  $parts = $serviceKey.Split('.')
  if ($parts.Count -ne 3) { throw 'unsupported_service_credential_format' }
  $encodedClaims = $parts[1].Replace('-', '+').Replace('_', '/')
  $encodedClaims = $encodedClaims.PadRight($encodedClaims.Length + ((4 - $encodedClaims.Length % 4) % 4), '=')
  $claims = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($encodedClaims)) | ConvertFrom-Json
  if ((Get-Field $claims 'ref') -cne 'tyaittqixrzufrqbppqb' -or (Get-Field $claims 'role') -cne 'service_role') { throw 'service_credential_project_or_role_mismatch' }
  $handler = [Net.Http.HttpClientHandler]::new()
  $handler.AllowAutoRedirect = $false
  $client = [Net.Http.HttpClient]::new($handler)
  $client.Timeout = [TimeSpan]::FromSeconds(30)
  $client.DefaultRequestHeaders.Add('apikey', $serviceKey)
  $client.DefaultRequestHeaders.Authorization = [Net.Http.Headers.AuthenticationHeaderValue]::new('Bearer', $serviceKey)

  $failureMessage = 'Owner preflight failed; no password requested'
  $profiles = @(Read-AdminJson "/rest/v1/profiles?select=user_id,account_id,account_role&account_id=eq.$tenantId&account_role=eq.owner")
  if ($profiles.Count -ne 1) { throw 'owner_not_unique' }
  $profile = $profiles[0]
  if ($profile.account_id -cne $tenantId -or $profile.account_role -cne 'owner' -or $profile.user_id -cne $expectedOwnerId) { throw 'owner_profile_mismatch' }
  $ownerPath = "/auth/v1/admin/users/$expectedOwnerId"
  $owner = Read-AdminJson $ownerPath
  if (!(Test-Owner $owner $expectedOwnerId)) { throw 'owner_identity_or_confirmation_mismatch' }
  Write-Output 'TARGET_VALIDATION=PASS'
  Write-Output 'SUPABASE_ADMIN_GET=PASS'
  Write-Output 'OWNER_RESOLUTION=PASS'

  $failureMessage = 'Password input validation failed; no update sent'
  $passwordSecure = Read-Host 'New password (minimum 16 characters; hidden)' -AsSecureString
  $confirmationSecure = Read-Host 'Confirm password (hidden)' -AsSecureString
  if ($passwordSecure.Length -lt 16 -or $confirmationSecure.Length -lt 16) { throw 'password_input_too_short' }
  $passwordPtr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($passwordSecure)
  $confirmationPtr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($confirmationSecure)
  $password = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($passwordPtr)
  $confirmation = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($confirmationPtr)
  if (![string]::Equals($password, $confirmation, [StringComparison]::Ordinal)) { throw 'password_input_mismatch' }
  $payload = @{ password = $password } | ConvertTo-Json -Compress
  $request = [Net.Http.HttpRequestMessage]::new([Net.Http.HttpMethod]::Put, "$expectedUrl$ownerPath")
  try {
    $request.Content = [Net.Http.StringContent]::new($payload, [Text.Encoding]::UTF8, 'application/json')
    $failureMessage = 'PUT transport failed; server outcome may be unknown; no automatic retry'
    # Single send only. Redirects are disabled; there is no retry or second update path.
    $attempted = $true
    $response = $client.SendAsync($request).GetAwaiter().GetResult()
    try {
      $putStatus = [int]$response.StatusCode
      if (!$response.IsSuccessStatusCode) {
        $failureMessage = 'Supabase rejected the PUT; response diagnostics unavailable'
        $responseBody = $response.Content.ReadAsStringAsync().GetAwaiter().GetResult()
        $safeError = Get-SafeHttpError $responseBody $putStatus
        $failureCode = $safeError.Code
        $failureMessage = $safeError.Message
        throw [Net.Http.HttpRequestException]::new('admin_put_rejected')
      }
      $putSucceeded = $true
    } finally { $response.Dispose(); $responseBody = $null }
  } finally { $request.Dispose() }
  $password = $null; $confirmation = $null; $payload = $null
  Write-Output 'PASSWORD_PUT_ATTEMPTED=YES'
  Write-Output "PASSWORD_PUT_STATUS=$putStatus"
  Write-Output 'PASSWORD_UPDATE=SUCCESS'
  $failureMessage = 'Password PUT succeeded but read-only owner verification failed; do not repeat the update'
  $ownerAfter = Read-AdminJson $ownerPath
  if (!(Test-Owner $ownerAfter $expectedOwnerId)) { throw 'post_update_owner_check_failed' }
  Write-Output 'POST_UPDATE_OWNER_CHECK=PASS'
  $exitCode = 0
} catch {
  $errorType = $_.Exception.GetType().FullName
  if ($errorType -notmatch '^[A-Za-z0-9_.+`]+$') { $errorType = 'UNAVAILABLE' }
  if ($putSucceeded) {
    Write-Output 'POST_UPDATE_OWNER_CHECK=FAIL'
    Write-Output "POST_UPDATE_OWNER_CHECK_ERROR_TYPE=$errorType"
    Write-Output 'POST_UPDATE_OWNER_CHECK_ERROR_MESSAGE=PUT succeeded; subsequent owner verification failed; do not retry PUT'
  } else {
    $attemptText = if ($attempted) { 'YES' } else { 'NO' }
    $statusText = if ($null -ne $putStatus) { [string]$putStatus } else { 'UNAVAILABLE' }
    Write-Output "PASSWORD_PUT_ATTEMPTED=$attemptText"
    Write-Output "PASSWORD_PUT_STATUS=$statusText"
    Write-Output "PASSWORD_PUT_ERROR_CODE=$failureCode"
    Write-Output "PASSWORD_PUT_ERROR_TYPE=$errorType"
    Write-Output "PASSWORD_PUT_ERROR_MESSAGE=$failureMessage"
    Write-Output 'PASSWORD_UPDATE=FAILED'
  }
} finally {
  $password = $null; $confirmation = $null; $payload = $null; $responseBody = $null
  if ($passwordPtr -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($passwordPtr) }
  if ($confirmationPtr -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($confirmationPtr) }
  if ($passwordSecure) { $passwordSecure.Dispose() }
  if ($confirmationSecure) { $confirmationSecure.Dispose() }
  if ($client) { $client.Dispose() }
  if ($handler) { $handler.Dispose() }
  $serviceKey = $null; $config = $null; $parts = $null; $claims = $null; $encodedClaims = $null
}
exit $exitCode
