[CmdletBinding()]
param(
    [int]$Port = 3010,
    [switch]$NoBrowser
)

$ErrorActionPreference = 'Stop'
$ProjectRoot = Split-Path -Parent $PSCommandPath
$SiteRoot = Join-Path $ProjectRoot 'src'
$ServerScript = Join-Path $ProjectRoot 'tools\whatsmedi-route-aware-preview.py'
$Url = "http://127.0.0.1:$Port/"

if (!(Test-Path -LiteralPath $SiteRoot)) { throw "Website source not found: $SiteRoot" }
if (!(Test-Path -LiteralPath $ServerScript)) { throw "Website server script not found: $ServerScript" }

$listener = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
if (!$listener) {
    $python = (Get-Command python.exe -ErrorAction SilentlyContinue).Source
    if (!$python) { throw 'Python was not found on PATH.' }
    Start-Process -FilePath $python -ArgumentList @($ServerScript, '--root', $SiteRoot, '--port', $Port) -WorkingDirectory $ProjectRoot -WindowStyle Hidden
}

$deadline = (Get-Date).AddSeconds(15)
do {
    try {
        $response = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 2
        if ($response.StatusCode -eq 200) { break }
    } catch {
        Start-Sleep -Milliseconds 400
    }
} while ((Get-Date) -lt $deadline)

if (!$response -or $response.StatusCode -ne 200) { throw "WhatsMedi preview did not become ready at $Url" }
Write-Host "WhatsMedi website ready — HTTP $($response.StatusCode): $Url" -ForegroundColor Green

if (!$NoBrowser) {
    $chrome = @(
        "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
        "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe"
    ) | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
    if ($chrome) { Start-Process -FilePath $chrome -ArgumentList @('--new-window', $Url) }
    else { Start-Process $Url }
}
