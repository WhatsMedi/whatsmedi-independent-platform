param([switch]$StopStarted)
$siteRoot='C:\Users\pc\WhatsMedi\whatsmedi-home-public-review-recovered'
$wacrmRoot='C:\Users\pc\WhatsMedi\wacrm'
$state=Join-Path $siteRoot '.live-development-pids.json'
if($StopStarted){if(Test-Path $state){(Get-Content $state|ConvertFrom-Json).pids|ForEach-Object{if(Get-Process -Id $_ -ErrorAction SilentlyContinue){Stop-Process -Id $_}};Remove-Item $state -Force};return}
function Ready($url){try{(Invoke-WebRequest -UseBasicParsing -TimeoutSec 3 $url).StatusCode -eq 200}catch{$false}}
function Listener($port){Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue|Select-Object -First 1}
$started=@()
if(-not (Listener 3010)){$p=Start-Process python.exe -ArgumentList @("`"$siteRoot\tools\whatsmedi-route-aware-preview.py`"",'--root',"`"$siteRoot\src`"",'--port','3010','--live-reload') -WorkingDirectory $siteRoot -WindowStyle Hidden -PassThru;$started+=$p.Id}
if(-not (Listener 3111)){$p=Start-Process npm.cmd -ArgumentList @('run','dev','--','--port','3111') -WorkingDirectory $wacrmRoot -WindowStyle Hidden -PassThru;$started+=$p.Id}
for($i=0;$i -lt 30 -and -not (Ready 'http://127.0.0.1:3010/');$i++){Start-Sleep 1}
for($i=0;$i -lt 30 -and -not (Ready 'http://localhost:3111/');$i++){Start-Sleep 1}
if(-not (Ready 'http://127.0.0.1:3010/') -or -not (Ready 'http://localhost:3111/')){throw 'Live development server readiness check failed'}
@{pids=$started}|ConvertTo-Json|Set-Content $state
$chrome=@("$env:ProgramFiles\Google\Chrome\Application\chrome.exe","${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe")|Where-Object{Test-Path $_}|Select-Object -First 1
if($chrome){Start-Process $chrome -ArgumentList @('--new-window','http://127.0.0.1:3010/','http://localhost:3111/provider')}
Write-Host 'Live preview ready: http://127.0.0.1:3010/ and http://localhost:3111/provider'
