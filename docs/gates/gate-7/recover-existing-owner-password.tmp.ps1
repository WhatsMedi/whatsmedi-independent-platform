$ErrorActionPreference = 'Stop'
$securePassword = $null
$secureConfirm = $null
$passwordPtr = [IntPtr]::Zero
$confirmPtr = [IntPtr]::Zero
$password = $null
$confirm = $null
$payload = $null
$updateSucceeded = $false

try {
  $supabaseUrl = $env:NEXT_PUBLIC_SUPABASE_URL.TrimEnd('/')
  $serviceKey = $env:SUPABASE_SERVICE_ROLE_KEY
  if ([string]::IsNullOrWhiteSpace($supabaseUrl) -or [string]::IsNullOrWhiteSpace($serviceKey)) {
    throw 'Required Supabase runtime configuration is unavailable.'
  }

  $tenantId = 'fa5d1da0-52e2-4395-96ba-3508fee1c04b'
  $targetEmail = 'nkhc.sandeep@gmail.com'
  $headers = @{ apikey = $serviceKey; Authorization = "Bearer $serviceKey" }
  $profiles = Invoke-RestMethod -Method Get -Headers $headers -Uri "$supabaseUrl/rest/v1/profiles?select=user_id,account_id,account_role&account_id=eq.$tenantId"

  $targetUserIds = @()
  foreach ($profile in @($profiles)) {
    $authUser = Invoke-RestMethod -Method Get -Headers $headers -Uri "$supabaseUrl/auth/v1/admin/users/$($profile.user_id)"
    if ([string]::Equals([string]$authUser.email, $targetEmail, [StringComparison]::OrdinalIgnoreCase) -and
        $profile.account_id -eq $tenantId -and
        $profile.account_role -eq 'owner' -and
        ($authUser.email_confirmed_at -or $authUser.confirmed_at)) {
      $targetUserIds += [string]$profile.user_id
    }
  }
  if ($targetUserIds.Count -ne 1) {
    throw 'The confirmed tenant-owner target did not resolve uniquely.'
  }

  $securePassword = Read-Host 'New password (minimum 16 characters; hidden)' -AsSecureString
  $secureConfirm = Read-Host 'Confirm password (hidden)' -AsSecureString
  if ($securePassword.Length -lt 16 -or $secureConfirm.Length -lt 16) {
    throw 'Password entries must each contain at least 16 characters.'
  }

  $passwordPtr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePassword)
  $confirmPtr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureConfirm)
  $password = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($passwordPtr)
  $confirm = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($confirmPtr)
  if (-not [string]::Equals($password, $confirm, [StringComparison]::Ordinal)) {
    throw 'Password entries do not match.'
  }

  $payload = @{ password = $password } | ConvertTo-Json -Compress
  $null = Invoke-RestMethod -Method Put -Headers $headers -ContentType 'application/json' -Body $payload -Uri "$supabaseUrl/auth/v1/admin/users/$($targetUserIds[0])"
  $updateSucceeded = $true
}
catch {
}
finally {
  $password = $null
  $confirm = $null
  $payload = $null
  if ($passwordPtr -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($passwordPtr) }
  if ($confirmPtr -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($confirmPtr) }
  if ($securePassword) { $securePassword.Dispose() }
  if ($secureConfirm) { $secureConfirm.Dispose() }
}

if ($updateSucceeded) {
  Write-Output 'PASSWORD_UPDATE=SUCCESS'
  exit 0
}

Write-Output 'PASSWORD_UPDATE=FAILED'
exit 1

