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

