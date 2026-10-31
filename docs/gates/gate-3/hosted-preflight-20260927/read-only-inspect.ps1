param([Parameter(Mandatory=$true)][string]$QueryFile,[Parameter(Mandatory=$true)][string]$ResultFile)
$ErrorActionPreference='Stop'
# Read existing credential only; no CLI bootstrap, login, refresh, or credential writes.
Add-Type @'
using System;
using System.Runtime.InteropServices;
public static class Gate3ExistingCredential {
 [StructLayout(LayoutKind.Sequential, CharSet=CharSet.Unicode)]
 public struct Credential { public uint Flags; public uint Type; public string TargetName; public string Comment; public System.Runtime.InteropServices.ComTypes.FILETIME LastWritten; public uint Size; public IntPtr Blob; public uint Persist; public uint AttributeCount; public IntPtr Attributes; public string Alias; public string UserName; }
 [DllImport("advapi32.dll", EntryPoint="CredReadW", CharSet=CharSet.Unicode, SetLastError=true)] public static extern bool Read(string target,uint type,uint flags,out IntPtr result);
 [DllImport("advapi32.dll")] public static extern void CredFree(IntPtr value);
}
'@
$query=Get-Content -LiteralPath $QueryFile -Raw
if ($query -notmatch '^\s*select\b' -or $query -match '(?i)\b(insert|update|delete|upsert|create|alter|drop|grant|revoke|call|do|copy|set_config|pg_terminate_backend)\b') { throw 'Only reviewed SELECT catalog queries are allowed' }
$pointer=[IntPtr]::Zero
if(-not [Gate3ExistingCredential]::Read('Supabase CLI:supabase',1,0,[ref]$pointer)){throw 'Existing credential unavailable; no login attempted'}
try {
 $credential=[Runtime.InteropServices.Marshal]::PtrToStructure($pointer,[type][Gate3ExistingCredential+Credential])
 $bytes=New-Object byte[] $credential.Size
 [Runtime.InteropServices.Marshal]::Copy($credential.Blob,$bytes,0,$bytes.Length)
 $token=if($bytes.Length -gt 1 -and $bytes[1] -eq 0){[Text.Encoding]::Unicode.GetString($bytes)}else{[Text.Encoding]::UTF8.GetString($bytes)}
 $token=$token.TrimEnd([char]0)
 [Array]::Clear($bytes,0,$bytes.Length)
} finally { [Gate3ExistingCredential]::CredFree($pointer) }
if($token -notmatch '^sbp_[A-Za-z0-9_\-]+$'){throw 'Unsupported existing credential encoding; value withheld'}
$headers=@{Authorization="Bearer $token"}
try {
 $result=Invoke-RestMethod -Method Post -Uri 'https://api.supabase.com/v1/projects/tyaittqixrzufrqbppqb/database/query/read-only' -Headers $headers -ContentType 'application/json' -Body (@{query=$query} | ConvertTo-Json -Compress) -TimeoutSec 60
 $result | ConvertTo-Json -Depth 80 | Set-Content -LiteralPath $ResultFile
 Write-Output 'Read-only endpoint succeeded; catalog result saved without credentials.'
} catch {
 $status=if($_.Exception.Response){[int]$_.Exception.Response.StatusCode}else{'transport error'}
 throw "Read-only inspection failed ($status); no fallback or bootstrap attempted."
} finally { $headers.Clear(); $token=$null }
